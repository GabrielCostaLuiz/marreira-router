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
export const AGENTE_DA_CONVERSA = 'marreira-router-painel/conversa-de-teste';

export const esquemaConversa = z.object({
  chave: z.string().trim().min(1, regra('escolhaAChave')).max(100),
  modelo: z.string().trim().min(1, regra('informeOModelo')).max(200),
  mensagens: z
    .array(z.object({ papel: z.enum(['user', 'assistant']), texto: z.string().trim().min(1, regra('mensagemVazia')).max(20_000, regra('mensagemLonga')) }))
    .min(1)
    .max(40, regra('conversaLonga', { max: 40 })),
});
export type DadosDaConversa = z.infer<typeof esquemaConversa>;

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

export async function conversarDeTeste(dados: DadosDaConversa, ator: Ator): Promise<RespostaDaConversa> {
  const linha = await db().apiKey.findUnique({ where: { id: dados.chave } });
  if (!linha) throw new Recusa('conversaChaveSumiu');
  if (linha.status !== 'active') throw new Recusa('conversaChaveRevogada');

  const corpo = { model: dados.modelo, stream: false, messages: dados.mensagens.map((m) => ({ role: m.papel, content: m.texto })) };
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
