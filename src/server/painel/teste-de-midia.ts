// Abas de teste do Simulador para busca, imagem e vídeo: o pedido vai pelo roteador de verdade (`atender`), com a chave
// escolhida, e gasta do orçamento da chave e aparece em Requisições, igual à conversa de teste (`conversa.ts`). Volta o que a
// tela mostra (as fontes, a figura, o id do vídeo) e o que o registro anotou (conta, tempo).
import { z } from 'zod';
import { db } from '@/server/db';
import { chaveDoBanco } from '@/server/foto';
import { atender } from '@/server/proxy/executor';
import { descarregarRegistros } from '@/server/proxy/registro';
import { consultarJob } from '@/server/proxy/videos';
import { serveOServico } from '@/upstream';
import { Recusa, type Ator } from './acao';
import { regra } from './validacao';

/** O nome do cliente em Requisições: dá para filtrar e separar o teste do tráfego de verdade. */
export const AGENTE_DO_TESTE_DE_MIDIA = 'marreira-router-painel/teste-de-midia';

const chave = z.string().trim().min(1, regra('escolhaAChave')).max(100);
const modelo = z.string().trim().min(1, regra('informeOModelo')).max(200);
const descricao = z.string().trim().min(1, regra('descricaoVazia')).max(4_000, regra('descricaoLonga'));

export const esquemaBuscaDeTeste = z.object({
  chave,
  /** O prefixo do provedor (`glm`); vazio = o primeiro da rota que busque. */
  provedor: z.string().trim().max(60),
  consulta: z.string().trim().min(1, regra('consultaVazia')).max(500, regra('ateCaracteres', { max: 500 })),
});
export const esquemaImagemDeTeste = z.object({ chave, modelo, descricao });
export const esquemaVideoDeTeste = z.object({ chave, modelo, descricao });
export const esquemaAndamentoDoVideo = z.object({ id: z.string().trim().min(1).max(80) });

type Base = { ok: boolean; status: number; mensagem: string | null; requisicaoId: string | null; conta: string | null; latenciaMs: number };
export type RespostaDaBusca = Base & { resultados: Array<{ titulo: string; url: string; trecho: string }> };
export type RespostaDaImagem = Base & { imagem: string | null };
export type RespostaDoVideo = Base & { id: string | null; andamento: string | null };
export type AndamentoDoVideo = { ok: boolean; status: string; pronto: boolean; custoUsd: number | null; mensagem: string | null };

type Json = Record<string, unknown> | null;
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const texto = (v: unknown) => (typeof v === 'string' ? v : '');

async function chaveAtiva(id: string) {
  const linha = await db().apiKey.findUnique({ where: { id } });
  if (!linha) throw new Recusa('conversaChaveSumiu');
  if (linha.status !== 'active') throw new Recusa('conversaChaveRevogada');
  return linha;
}

/** Passa um pedido pelo roteador com a chave escolhida e lê o que o registro anotou dele. */
async function passarPeloRoteador(chaveId: string, rota: '/v1/search' | '/v1/images/generations' | '/v1/videos/generations', corpo: unknown, ator: Ator) {
  const linha = await chaveAtiva(chaveId);
  const pedido = new Request(`http://painel.interno${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': AGENTE_DO_TESTE_DE_MIDIA }, body: JSON.stringify(corpo) });
  const inicio = Date.now();
  const resposta = await atender(pedido, rota, { chave: chaveDoBanco(linha), ip: ator.ip });
  const latenciaMs = Date.now() - inicio;
  const requisicaoId = resposta.headers.get('x-mr-request-id');
  const json = objeto(await resposta.json().catch(() => null)) as Json;
  const erro = objeto(json?.error);
  const mensagem = resposta.ok ? null : texto(erro?.message) || `HTTP ${resposta.status}`;
  // O registro grava em lote: descarrega agora para ler a conta que serviu.
  await descarregarRegistros();
  const log = requisicaoId ? await db().requestLog.findUnique({ where: { id: requisicaoId }, select: { servedAccountId: true } }) : null;
  const conta = log?.servedAccountId ? await db().account.findUnique({ where: { id: log.servedAccountId }, select: { alias: true, providerId: true } }) : null;
  const base: Base = { ok: resposta.ok, status: resposta.status, mensagem, requisicaoId, conta: conta ? `${conta.providerId}@${conta.alias}` : null, latenciaMs };
  return { base, json };
}

export async function buscarDeTeste(dados: z.infer<typeof esquemaBuscaDeTeste>, ator: Ator): Promise<RespostaDaBusca> {
  const corpo = { query: dados.consulta, ...(dados.provedor ? { model: `${dados.provedor}/search` } : {}) };
  const { base, json } = await passarPeloRoteador(dados.chave, '/v1/search', corpo, ator);
  const itens = Array.isArray(json?.results) ? json.results : [];
  const resultados = itens
    .map((i) => objeto(i))
    .filter((i): i is Record<string, unknown> => i !== null && !!texto(i.url))
    .map((i) => ({ titulo: texto(i.title) || texto(i.url), url: texto(i.url), trecho: texto(i.snippet) }));
  return { ...base, resultados };
}

/** Só endereço http(s) ou imagem embutida vira `src`: o resto (javascript:, file:, data:text/html) nunca chega ao navegador. */
const ORIGEM_DA_IMAGEM = /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i;

/** A figura de um item de `/v1/images/generations`: base64 (vira imagem embutida) ou endereço; `null` se não for uma figura segura. */
export function origemDaImagem(item: Record<string, unknown> | null): string | null {
  const embutida = texto(item?.b64_json);
  const origem = embutida ? `data:image/png;base64,${embutida}` : texto(item?.url);
  return ORIGEM_DA_IMAGEM.test(origem) ? origem : null;
}

export async function gerarImagemDeTeste(dados: z.infer<typeof esquemaImagemDeTeste>, ator: Ator): Promise<RespostaDaImagem> {
  const { base, json } = await passarPeloRoteador(dados.chave, '/v1/images/generations', { model: dados.modelo, prompt: dados.descricao, n: 1 }, ator);
  return { ...base, imagem: origemDaImagem(objeto(Array.isArray(json?.data) ? json.data[0] : null)) };
}

export async function criarVideoDeTeste(dados: z.infer<typeof esquemaVideoDeTeste>, ator: Ator): Promise<RespostaDoVideo> {
  const { base, json } = await passarPeloRoteador(dados.chave, '/v1/videos/generations', { model: dados.modelo, prompt: dados.descricao }, ator);
  return { ...base, id: texto(json?.id) || null, andamento: texto(json?.status) || null };
}

/** O andamento do vídeo criado pela aba (a sessão manda; o painel acha o job pelo id, sem a chave de API). */
export async function andamentoDoVideoDeTeste(dados: z.infer<typeof esquemaAndamentoDoVideo>): Promise<AndamentoDoVideo> {
  const job = await db().videoJob.findUnique({ where: { id: dados.id } });
  if (!job) return { ok: false, status: 'not_found', pronto: false, custoUsd: null, mensagem: null };
  const resposta = await consultarJob(job);
  const json = objeto(await resposta.json().catch(() => null));
  if (!resposta.ok) return { ok: false, status: job.status, pronto: false, custoUsd: null, mensagem: texto(objeto(json?.error)?.message) || `HTTP ${resposta.status}` };
  const status = texto(json?.status) || job.status;
  const custo = objeto(json?.usage)?.cost;
  const erro = texto(json?.error);
  return { ok: true, status, pronto: status === 'completed', custoUsd: typeof custo === 'number' ? custo : null, mensagem: erro || null };
}

/** Os provedores conectados que fazem busca: as opções do seletor da aba (o prefixo é o id do provedor no roteador). */
export async function provedoresDeBusca(): Promise<Array<{ id: string; nome: string }>> {
  const linhas = await db().provider.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, upstreamId: true } });
  return linhas.filter((p) => serveOServico(p.upstreamId, 'busca')).map((p) => ({ id: p.id, nome: p.name }));
}
