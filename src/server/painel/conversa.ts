// Conversa de teste do Simulador: a mensagem passa pelo roteador de verdade com a chave escolhida (escopo, limites,
// orçamento, rota, registro: tudo igual a um pedido de fora) e vai ao provedor. Volta o texto da resposta e o que o
// registro anotou dela: conta e modelo que serviram, tokens reais (sem a margem de +2000 que o cliente recebe), custo
// e o rastro da decisão. Gasta do orçamento da chave e aparece em Requisições, como qualquer pedido.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { z } from 'zod';
import type { PassoDoRastro } from '@/engine/tipos';
import { db } from '@/server/db';
import { chaveDoBanco } from '@/server/foto';
import { atender } from '@/server/proxy/executor';
import { descarregarRegistros } from '@/server/proxy/registro';
import { Recusa, type Ator } from './acao';
import { regra } from './validacao';

/** O nome do cliente em Requisições: dá para filtrar e separar o teste do tráfego de verdade. */
export const AGENTE_DA_CONVERSA = 'gabriel-router-painel/conversa-de-teste';

export const LIMITE_DA_CONVERSA_BYTES = 8 * 1024 * 1024;

const esquemaReferenciaDeArquivo = z.object({ indice: z.number().int().min(0), tipo: z.enum(['imagem', 'audio']) });

export const esquemaConversa = z.object({
  chave: z.string().trim().min(1, regra('escolhaAChave')).max(100),
  modelo: z.string().trim().min(1, regra('informeOModelo')).max(200),
  mensagens: z
    .array(z.object({
      papel: z.enum(['user', 'assistant']),
      texto: z.string().trim().max(20_000, regra('mensagemLonga')),
      anexos: z.array(esquemaReferenciaDeArquivo).max(20).default([]),
    }))
    .min(1)
    .max(40, regra('conversaLonga', { max: 40 }))
    .superRefine((mensagens, contexto) => {
      for (const [indice, mensagem] of mensagens.entries()) {
        if (mensagem.papel === 'assistant' && (!mensagem.texto || mensagem.anexos.length)) {
          contexto.addIssue({ code: 'custom', path: [indice], message: regra('mensagemVazia') });
        }
        if (mensagem.papel === 'user' && !mensagem.texto && !mensagem.anexos.length) {
          contexto.addIssue({ code: 'custom', path: [indice], message: regra('mensagemVazia') });
        }
      }
    }),
});
const MIME_IMAGEM = new Set(['image/png', 'image/jpeg', 'image/webp']);
const FORMATO_AUDIO: Record<string, 'mp3' | 'wav'> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

function base64DoArquivo(arquivo: File): Promise<string> {
  return arquivo.arrayBuffer().then((bytes) => Buffer.from(bytes).toString('base64'));
}

export type RespostaDaConversa = {
  ok: boolean;
  /** A resposta do modelo, ou a mensagem de erro que o cliente receberia. */
  texto: string;
  status: number;
  requisicaoId: string | null;
  conta: string | null;
  modeloServido: string | null;
  latenciaMs: number;
  entrada: number | null;
  saida: number | null;
  custoUsd: number | null;
  equivalenteUsd: number | null;
  rastro: PassoDoRastro[];
};

type CorpoDaResposta = { choices?: Array<{ message?: { content?: unknown } }>; error?: { message?: unknown } } | null;

function textoDe(conteudo: unknown): string {
  if (typeof conteudo === 'string') return conteudo;
  if (Array.isArray(conteudo)) return conteudo.map((p) => (p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string' ? (p as { text: string }).text : '')).join('');
  return '';
}

export async function conversarDeTeste(entrada: unknown, ator: Ator, arquivos: File[] = []): Promise<RespostaDaConversa> {
  const dados = esquemaConversa.parse(entrada);
  const linha = await db().apiKey.findUnique({ where: { id: dados.chave } });
  if (!linha) throw new Recusa('conversaChaveSumiu');
  if (linha.status !== 'active') throw new Recusa('conversaChaveRevogada');

  const referencias = dados.mensagens.flatMap((m) => m.anexos);
  if (referencias.length > 20 || referencias.some((a) => a.indice >= arquivos.length) || new Set(referencias.map((a) => a.indice)).size !== referencias.length || referencias.length !== arquivos.length) {
    throw new Recusa('conversaAnexoInvalido');
  }
  if (arquivos.some((a) => !a.size) || arquivos.reduce((soma, a) => soma + a.size, 0) > LIMITE_DA_CONVERSA_BYTES) {
    if (arquivos.some((a) => !a.size)) throw new Recusa('conversaAnexoInvalido');
    throw new Recusa('conversaAnexosGrandes');
  }
  if (arquivos.some((a) => !MIME_IMAGEM.has(a.type) && !FORMATO_AUDIO[a.type])) {
    throw new Recusa('conversaAnexoInvalido');
  }

  const mensagens = await Promise.all(dados.mensagens.map(async (m) => {
    if (!m.anexos.length) return { role: m.papel, content: m.texto };
    const conteudo: Array<Record<string, unknown>> = [];
    if (m.texto) conteudo.push({ type: 'text', text: m.texto });
    for (const anexo of m.anexos) {
      const arquivo = arquivos[anexo.indice]!;
      if (anexo.tipo === 'imagem' && MIME_IMAGEM.has(arquivo.type)) {
        const base64 = await base64DoArquivo(arquivo);
        conteudo.push({ type: 'image_url', image_url: { url: `data:${arquivo.type};base64,${base64}` } });
      } else if (anexo.tipo === 'audio' && FORMATO_AUDIO[arquivo.type]) {
        conteudo.push({ type: 'input_audio', input_audio: { data: await base64DoArquivo(arquivo), format: FORMATO_AUDIO[arquivo.type] } });
      } else {
        throw new Recusa('conversaAnexoInvalido');
      }
    }
    return { role: m.papel, content: conteudo };
  }));
  const corpo = { model: dados.modelo, stream: false, messages: mensagens };
  const pedido = new Request('http://painel.interno/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': AGENTE_DA_CONVERSA },
    body: JSON.stringify(corpo),
  });
  const inicio = Date.now();
  const resposta = await atender(pedido, '/v1/chat/completions', { chave: chaveDoBanco(linha), ip: ator.ip });
  const latenciaMs = Date.now() - inicio;
  const requisicaoId = resposta.headers.get('x-mr-request-id');
  const json = (await resposta.json().catch(() => null)) as CorpoDaResposta;
  const texto = resposta.ok ? textoDe(json?.choices?.[0]?.message?.content) : typeof json?.error?.message === 'string' ? json.error.message : textosDoPainel[await idiomaDoPedido()].conversa.respondeu(resposta.status);

  // O registro grava em lote: descarrega agora para ler o que ele anotou desta requisição.
  await descarregarRegistros();
  const log = requisicaoId
    ? await db().requestLog.findUnique({
        where: { id: requisicaoId },
        select: { servedAccountId: true, servedModel: true, inputTokens: true, outputTokens: true, costUsd: true, equivUsd: true, trace: true },
      })
    : null;
  const conta = log?.servedAccountId ? await db().account.findUnique({ where: { id: log.servedAccountId }, select: { alias: true, providerId: true } }) : null;
  return {
    ok: resposta.ok,
    texto,
    status: resposta.status,
    requisicaoId,
    conta: conta ? `${conta.providerId}@${conta.alias}` : null,
    modeloServido: log?.servedModel ?? null,
    latenciaMs,
    entrada: log?.inputTokens ?? null,
    saida: log?.outputTokens ?? null,
    custoUsd: log?.costUsd === null || log?.costUsd === undefined ? null : Number(log.costUsd),
    equivalenteUsd: log?.equivUsd === null || log?.equivUsd === undefined ? null : Number(log.equivUsd),
    rastro: Array.isArray(log?.trace) ? (log.trace as PassoDoRastro[]) : [],
  };
}
