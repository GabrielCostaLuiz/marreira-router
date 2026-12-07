// Vídeo (`/v1/videos/*`): a geração é um job assíncrono no provedor (POST cria, GET consulta, o arquivo pronto baixa COM A CHAVE
// DA CONTA). A criação passa pelo `atender` como qualquer pedido (chave, escopo, failover, registro) e depois cai em
// `guardarVideoCriado`; a consulta e o download são daqui: o cliente só conhece o id NOSSO (`vid_…`), nunca o do provedor, o
// endereço dele nem a chave da conta. Só a chave que criou o vídeo o enxerga (as outras recebem 404, como se não existisse).
import { randomBytes } from 'node:crypto';
import { textosDoProxy } from '@/i18n/proxy';
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';
import { idiomaDaInstancia } from '@/server/foto';
import { autenticar } from './chave';
import { garantirTokenValido, lerCredenciais } from './credenciais';
import { respostaDeErro } from './respostas';

const log = logDaArea('video');
const ENDPOINT = '/v1/videos';
const PRAZO_DA_CONSULTA_MS = 30_000;
/** O arquivo pode ser grande e o cliente pode estar numa rede lenta: o teto é do download inteiro, não do primeiro byte. */
const PRAZO_DO_DOWNLOAD_MS = 10 * 60_000;
const ORIGEM_PADRAO = 'https://openrouter.ai';
/**
 * Onde a chave da conta pode ser enviada. O `polling_url` que o provedor devolve é guardado e seguido depois, com a chave:
 * sem esta lista, um endereço trocado levaria a chave da conta para onde não deve (e para dentro do servidor).
 */
const HOSTS_DE_VIDEO = new Set(['openrouter.ai', 'eu.openrouter.ai', 'us.openrouter.ai']);
const INDICE_MAXIMO = 9;

/** O endereço é do provedor de vídeo conferido: https, host da lista, sem porta nem credencial, no caminho da API de vídeo. */
export function enderecoDeVideoPermitido(texto: string | null | undefined): URL | null {
  if (!texto) return null;
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  if (!HOSTS_DE_VIDEO.has(url.hostname)) return null;
  if (!url.pathname.startsWith('/api/v1/videos/')) return null;
  return url;
}

export const novoIdDeVideo = () => `vid_${randomBytes(18).toString('base64url')}`;

type Dados = Record<string, unknown>;

const texto = (v: unknown) => (typeof v === 'string' && v ? v : null);
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** O que o cliente recebe: o formato do OpenRouter, com o id e os endereços do roteador no lugar dos do provedor. */
export function videoParaOCliente(id: string, modelo: string, dados: Dados): Dados {
  const urls = Array.isArray(dados.unsigned_urls) ? dados.unsigned_urls.filter((u) => typeof u === 'string') : [];
  const custo = numero((dados.usage as Dados | undefined)?.cost);
  const erro = texto(dados.error) ?? texto((dados.error as Dados | undefined)?.message);
  return {
    id,
    object: 'video.generation',
    model: modelo,
    status: texto(dados.status) ?? 'pending',
    polling_url: `/v1/videos/${id}`,
    ...(urls.length ? { unsigned_urls: urls.map((_, i) => `/v1/videos/${id}/content?index=${i}`) } : {}),
    ...(custo !== null ? { usage: { cost: custo } } : {}),
    ...(erro ? { error: erro } : {}),
  };
}

const lerJson = (corpo: string): Dados | null => {
  try {
    const lido: unknown = JSON.parse(corpo);
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? (lido as Dados) : null;
  } catch {
    return null;
  }
};

/**
 * Depois de o provedor aceitar a criação: grava o job e devolve a resposta com o id e os endereços nossos. Resposta que não é
 * um job criado (erro, ou provedor que devolve o vídeo na hora) segue como veio.
 * Se a gravação falhar, o job JÁ existe (e é cobrado) no provedor: devolve 502 dizendo para não repetir, e a resposta é um
 * SUCESSO para o executor, que não pode passar o pedido a outra conta (seria um segundo vídeo cobrado).
 */
export async function guardarVideoCriado(a: { chaveId: string; contaId: string; provedorId: string; upstreamId: string; modelo: string; resposta: Response }): Promise<Response> {
  const corpo = await a.resposta.text();
  const dados = lerJson(corpo);
  const idDoProvedor = texto(dados?.id);
  if (!a.resposta.ok || !dados || !idDoProvedor) {
    return new Response(corpo, { status: a.resposta.status, headers: { 'Content-Type': a.resposta.headers.get('content-type') ?? 'application/json' } });
  }
  const id = novoIdDeVideo();
  try {
    await db().videoJob.create({
      data: {
        id,
        keyId: a.chaveId,
        accountId: a.contaId,
        providerId: a.provedorId,
        upstreamId: a.upstreamId,
        upstreamJobId: idDoProvedor,
        pollingUrl: enderecoDeVideoPermitido(texto(dados.polling_url))?.toString() ?? null,
        model: a.modelo,
        status: texto(dados.status) ?? 'pending',
      },
    });
  } catch (e) {
    log.error({ conta: a.contaId, job: idDoProvedor, erro: (e as Error).message }, 'vídeo criado no provedor, mas o job não foi gravado');
    const t = textosDoProxy[await idiomaDaInstancia()].erros;
    return respostaDeErro(ENDPOINT, 502, t.videoNaoGuardado(idDoProvedor), { codigo: 'video_nao_guardado' });
  }
  return Response.json(videoParaOCliente(id, a.modelo, dados), { status: a.resposta.status });
}

export type JobDeVideo = NonNullable<Awaited<ReturnType<ReturnType<typeof db>['videoJob']['findUnique']>>>;
type Job = JobDeVideo;

/** A chave do pedido e o job dela; qualquer outra coisa é uma resposta de erro pronta (404 para job de outra chave). */
async function jobDaChave(request: Request, id: string): Promise<{ job: Job } | { erro: Response }> {
  const t = textosDoProxy[await idiomaDaInstancia()].erros;
  const auth = await autenticar(request.headers);
  if ('erro' in auth) {
    return { erro: respostaDeErro(ENDPOINT, 401, auth.erro === 'ausente' ? t.faltaChave(t.ondeVaiAChave.padrao) : t.chaveInvalida, { codigo: 'chave_invalida' }) };
  }
  const { chave } = auth;
  if (chave.status !== 'active' || (chave.expiraEm !== null && chave.expiraEm <= Date.now())) {
    return { erro: respostaDeErro(ENDPOINT, 401, t.chaveInvalida, { codigo: 'chave_invalida' }) };
  }
  const job = await db().videoJob.findUnique({ where: { id } });
  if (!job || job.keyId !== chave.id) return { erro: respostaDeErro(ENDPOINT, 404, t.videoNaoEncontrado, { codigo: 'video_nao_encontrado' }) };
  return { job };
}

/** A chave da conta que criou o job (renovada se preciso), lida na hora e nunca devolvida ao cliente. */
async function chaveDaConta(job: Job): Promise<string | null> {
  const credenciais = await garantirTokenValido(job.upstreamId, job.accountId, await lerCredenciais(job.accountId));
  return texto(credenciais.accessToken) ?? texto(credenciais.apiKey);
}

/** O endereço de consulta do job: o que o provedor devolveu (pode ser regional) ou o padrão. */
function enderecoDoJob(job: Job): URL {
  return enderecoDeVideoPermitido(job.pollingUrl) ?? new URL(`${ORIGEM_PADRAO}/api/v1/videos/${encodeURIComponent(job.upstreamJobId)}`);
}

async function chamarProvedor(job: Job, url: URL, prazoMs: number, sinal?: AbortSignal): Promise<Response> {
  const chave = await chaveDaConta(job);
  if (!chave) throw new Error('conta sem chave');
  // Sem seguir redirecionamento: a chave só vai ao endereço conferido.
  return fetch(url, { headers: { authorization: `Bearer ${chave}`, accept: '*/*' }, redirect: 'manual', signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(prazoMs)]) : AbortSignal.timeout(prazoMs) });
}

/** `GET /v1/videos/{id}`: o andamento do job; ao concluir, os endereços do arquivo (do roteador) e o custo que o provedor informou. */
export async function consultarVideo(request: Request, id: string): Promise<Response> {
  const achado = await jobDaChave(request, id);
  if ('erro' in achado) return achado.erro;
  return consultarJob(achado.job);
}

/** O mesmo, para quem já achou o job (o painel acha pelo id, sem a chave de API: quem decide é a sessão). */
export async function consultarJob(job: Job): Promise<Response> {
  const t = textosDoProxy[await idiomaDaInstancia()].erros;
  let r: Response;
  try {
    r = await chamarProvedor(job, enderecoDoJob(job), PRAZO_DA_CONSULTA_MS);
  } catch (e) {
    log.warn({ job: job.id, erro: (e as Error).message }, 'consulta do vídeo falhou');
    return respostaDeErro(ENDPOINT, 502, t.videoSemResposta(0), { codigo: 'video_sem_resposta' });
  }
  if (!r.ok) {
    await r.body?.cancel().catch(() => undefined);
    return respostaDeErro(ENDPOINT, r.status === 404 ? 404 : 502, t.videoSemResposta(r.status), { codigo: 'video_sem_resposta' });
  }
  const dados = lerJson(await r.text());
  if (!dados) return respostaDeErro(ENDPOINT, 502, t.videoSemResposta(r.status), { codigo: 'video_sem_resposta' });
  const status = texto(dados.status) ?? job.status;
  const custo = numero((dados.usage as Dados | undefined)?.cost);
  if (status !== job.status || (custo !== null && job.costUsd === null)) {
    await db().videoJob.update({ where: { id: job.id }, data: { status, ...(custo !== null ? { costUsd: custo } : {}) } }).catch(() => undefined);
  }
  return Response.json(videoParaOCliente(job.id, job.model, dados), { headers: { 'Cache-Control': 'no-store' } });
}

/** `GET /v1/videos/{id}/content?index=0`: o arquivo, baixado com a chave da conta e repassado em fluxo. */
export async function baixarVideo(request: Request, id: string, indice: string | null): Promise<Response> {
  const achado = await jobDaChave(request, id);
  if ('erro' in achado) return achado.erro;
  return baixarJob(achado.job, indice, request.signal);
}

/** O mesmo, para quem já achou o job. `sinal` = o cliente saiu: cancela o download no provedor. */
export async function baixarJob(job: Job, indice: string | null, sinal?: AbortSignal): Promise<Response> {
  const t = textosDoProxy[await idiomaDaInstancia()].erros;
  const n = indice === null ? 0 : Number(indice);
  if (!Number.isInteger(n) || n < 0 || n > INDICE_MAXIMO) return respostaDeErro(ENDPOINT, 400, t.videoNaoEncontrado, { codigo: 'indice_invalido' });
  const url = enderecoDoJob(job);
  url.pathname = `${url.pathname.replace(/\/$/, '')}/content`;
  url.search = `?index=${n}`;
  let r: Response;
  try {
    r = await chamarProvedor(job, url, PRAZO_DO_DOWNLOAD_MS, sinal);
  } catch (e) {
    log.warn({ job: job.id, erro: (e as Error).message }, 'download do vídeo falhou');
    return respostaDeErro(ENDPOINT, 502, t.videoSemResposta(0), { codigo: 'video_sem_resposta' });
  }
  if (!r.ok || !r.body) {
    await r.body?.cancel().catch(() => undefined);
    return respostaDeErro(ENDPOINT, r.status === 404 ? 404 : 502, t.videoSemResposta(r.status), { codigo: 'video_sem_resposta' });
  }
  const cabecalhos = new Headers({ 'Content-Type': r.headers.get('content-type') ?? 'video/mp4', 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="${job.id}.mp4"` });
  const tamanho = r.headers.get('content-length');
  if (tamanho) cabecalhos.set('Content-Length', tamanho);
  return new Response(r.body, { status: 200, headers: cabecalhos });
}
