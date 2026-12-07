// Vídeo de ponta a ponta com um OpenRouter de mentira (nenhuma chamada real): criar (POST /v1/videos/generations), consultar
// (GET /v1/videos/{id}) e baixar (GET /v1/videos/{id}/content). O que o cliente nunca pode ver: o id do provedor, o endereço
// dele e a chave da conta. O que nunca pode acontecer: outra chave enxergar o vídeo, ou a chave da conta ir a um host de fora.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as criar } from '@/app/api/v1/videos/generations/route';
import { GET as arquivo } from '@/app/api/v1/videos/[id]/content/route';
import { GET as consultar } from '@/app/api/v1/videos/[id]/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { faxinaDosVideos } from '@/server/tarefas/faxina';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';
import { enderecoDeVideoPermitido } from './videos';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const VIDEO = Uint8Array.from({ length: 4096 }, (_, i) => (i * 7) % 251);
const fetchDeVerdade = globalThis.fetch;
type Chamada = { metodo: string; url: string; autorizacao: string | null; corpo: unknown };
let chamadas: Chamada[] = [];
let andamento: 'in_progress' | 'completed' = 'in_progress';
let criacaoFalha = false;
let pollingDoProvedor = 'https://eu.openrouter.ai/api/v1/videos/job-abc';
let chaveA = '';
let chaveB = '';

/** O OpenRouter de mentira: cria o job, informa o andamento e entrega o arquivo só a quem manda a chave da conta. */
async function openRouterFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (!url.hostname.endsWith('openrouter.ai')) return fetchDeVerdade(entrada, init);
  const autorizacao = new Headers(init?.headers).get('authorization');
  chamadas.push({ metodo: init?.method ?? 'GET', url: url.toString(), autorizacao, corpo: init?.body });
  if (autorizacao !== 'Bearer or-chave-da-conta') return Response.json({ error: { code: 401, message: 'Missing Authentication header' } }, { status: 401 });
  if (init?.method === 'POST' && url.pathname === '/api/v1/videos') {
    if (criacaoFalha) return Response.json({ error: { code: 500, message: 'Internal Server Error' } }, { status: 500 });
    return Response.json({ id: 'job-abc', generation_id: 'gen-1', polling_url: pollingDoProvedor, status: 'pending' }, { status: 202 });
  }
  if (url.pathname === '/api/v1/videos/job-abc/content') return new Response(VIDEO, { headers: { 'content-type': 'video/mp4', 'content-length': String(VIDEO.byteLength) } });
  if (url.pathname === '/api/v1/videos/job-abc') {
    if (andamento === 'in_progress') return Response.json({ id: 'job-abc', status: 'in_progress', polling_url: pollingDoProvedor });
    return Response.json({
      id: 'job-abc',
      status: 'completed',
      polling_url: pollingDoProvedor,
      urls: ['https://openrouter.ai/api/v1/videos/media/token-assinado'],
      unsigned_urls: ['https://openrouter.ai/api/v1/videos/job-abc/content?index=0'],
      usage: { cost: 0.5, is_byok: false },
    });
  }
  return Response.json({ error: 'rota desconhecida' }, { status: 404 });
}

async function criarChave(nome: string) {
  const gerada = gerarChaveDeApi();
  await db().apiKey.create({
    data: { name: nome, prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { openrouter: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  return gerada.valor;
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "VideoJob", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({ data: { id: 'openrouter', upstreamId: 'openrouter', name: 'OpenRouter', kind: 'apikey', strategy: 'priority', models: [] } });
  const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-or', { apiKey: 'or-chave-da-conta' });
  await db().account.create({ data: { id: 'conta-or', providerId: 'openrouter', alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
  chaveA = await criarChave('A');
  chaveB = await criarChave('B');
  esquecerChaves();
  invalidarFoto();
  esquecerCredencial();
  zerarLimitador();
  estadoVivo().esquecer('conta-or');
  chamadas = [];
  andamento = 'in_progress';
  criacaoFalha = false;
  pollingDoProvedor = 'https://eu.openrouter.ai/api/v1/videos/job-abc';
  vi.stubGlobal('fetch', openRouterFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

const comChave = (chave: string) => ({ authorization: `Bearer ${chave}` });
const pedirCriacao = (corpo: unknown, chave = chaveA) =>
  new Request('http://127.0.0.1:20140/v1/videos/generations', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'teste/1.0', ...comChave(chave) }, body: JSON.stringify(corpo) });
const pedirLeitura = (caminho: string, chave: string | null = chaveA) => new Request(`http://127.0.0.1:20140${caminho}`, { headers: chave ? comChave(chave) : {} });
const contexto = (id: string) => ({ params: Promise.resolve({ id }) });

async function criarUm() {
  const r = await criar(pedirCriacao({ model: 'openrouter/google/veo-3.1', prompt: 'um gato na praia', duration: 8 }));
  const corpo = (await r.json()) as { id: string; polling_url: string; status: string };
  return { r, corpo };
}

describe('criar vídeo', () => {
  it('o provedor recebe o modelo sem o prefixo e a chave da conta; o cliente recebe o id e o endereço do roteador', async () => {
    const { r, corpo } = await criarUm();
    expect(r.status).toBe(202);
    expect(corpo.id).toMatch(/^vid_/);
    expect(corpo).toMatchObject({ object: 'video.generation', status: 'pending', polling_url: `/v1/videos/${corpo.id}` });
    const texto = JSON.stringify(corpo);
    expect(texto).not.toContain('job-abc');
    expect(texto).not.toContain('openrouter.ai');
    const enviado = chamadas.find((c) => c.metodo === 'POST');
    expect(enviado?.url).toBe('https://openrouter.ai/api/v1/videos');
    expect(enviado?.autorizacao).toBe('Bearer or-chave-da-conta');
    expect(JSON.parse(String(enviado?.corpo))).toMatchObject({ model: 'google/veo-3.1', prompt: 'um gato na praia', duration: 8 });
    expect(await db().videoJob.findUniqueOrThrow({ where: { id: corpo.id } })).toMatchObject({
      upstreamJobId: 'job-abc',
      pollingUrl: 'https://eu.openrouter.ai/api/v1/videos/job-abc',
      accountId: 'conta-or',
      providerId: 'openrouter',
      model: 'google/veo-3.1',
      status: 'pending',
    });
    await descarregarRegistros();
    expect(await db().requestLog.findFirstOrThrow()).toMatchObject({ endpoint: '/v1/videos/generations', status: 202, servedAccountId: 'conta-or' });
  });

  it('erro 5xx na criação NÃO é repetido na mesma conta (o job pode já existir e cobrar), mesmo com "novas tentativas" ligadas', async () => {
    await db().provider.update({ where: { id: 'openrouter' }, data: { retries: 3 } });
    invalidarFoto();
    criacaoFalha = true;
    const r = await criar(pedirCriacao({ model: 'openrouter/google/veo-3.1', prompt: 'um gato' }));
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(chamadas.filter((c) => c.metodo === 'POST')).toHaveLength(1);
    expect(await db().videoJob.count()).toBe(0);
  });

  it('sem `prompt`: 400 que diz o que falta, sem chamar o provedor', async () => {
    const r = await criar(pedirCriacao({ model: 'openrouter/google/veo-3.1' }));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('prompt_ausente');
    expect(chamadas).toHaveLength(0);
  });

  it('o endereço de consulta de fora da lista nunca é guardado (a chave da conta iria para lá)', async () => {
    pollingDoProvedor = 'https://evil.example/api/v1/videos/job-abc';
    const { corpo } = await criarUm();
    expect((await db().videoJob.findUniqueOrThrow({ where: { id: corpo.id } })).pollingUrl).toBeNull();
    andamento = 'completed';
    const r = await consultar(pedirLeitura(`/v1/videos/${corpo.id}`), contexto(corpo.id));
    expect(r.status).toBe(200);
    expect(chamadas.some((c) => c.url.includes('evil.example'))).toBe(false);
    expect(chamadas.at(-1)?.url).toBe('https://openrouter.ai/api/v1/videos/job-abc');
  });
});

describe('consultar e baixar', () => {
  it('em andamento: só o status; pronto: os endereços do ROTEADOR e o custo que o provedor informou', async () => {
    const { corpo } = await criarUm();
    const andando = await consultar(pedirLeitura(`/v1/videos/${corpo.id}`), contexto(corpo.id));
    expect(await andando.json()).toMatchObject({ id: corpo.id, status: 'in_progress' });
    expect(chamadas.at(-1)?.url).toBe('https://eu.openrouter.ai/api/v1/videos/job-abc');

    andamento = 'completed';
    const pronto = await consultar(pedirLeitura(`/v1/videos/${corpo.id}`), contexto(corpo.id));
    const dados = (await pronto.json()) as { status: string; unsigned_urls: string[]; usage: { cost: number }; urls?: unknown };
    expect(dados).toMatchObject({ status: 'completed', unsigned_urls: [`/v1/videos/${corpo.id}/content?index=0`], usage: { cost: 0.5 } });
    expect(dados.urls).toBeUndefined();
    const texto = JSON.stringify(dados);
    expect(texto).not.toContain('openrouter.ai');
    expect(texto).not.toContain('token-assinado');
    expect(await db().videoJob.findUniqueOrThrow({ where: { id: corpo.id } })).toMatchObject({ status: 'completed' });
    expect(Number((await db().videoJob.findUniqueOrThrow({ where: { id: corpo.id } })).costUsd)).toBe(0.5);
  });

  it('o arquivo vem do provedor com a chave da conta e chega ao cliente sem ela', async () => {
    const { corpo } = await criarUm();
    andamento = 'completed';
    const r = await arquivo(pedirLeitura(`/v1/videos/${corpo.id}/content?index=0`), contexto(corpo.id));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('video/mp4');
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(VIDEO);
    const baixado = chamadas.at(-1);
    expect(baixado?.url).toBe('https://eu.openrouter.ai/api/v1/videos/job-abc/content?index=0');
    expect(baixado?.autorizacao).toBe('Bearer or-chave-da-conta');
    expect([...r.headers.keys()].join(',')).not.toMatch(/authorization|x-api-key/);
  });

  it('índice fora do intervalo: 400, sem chamar o provedor', async () => {
    const { corpo } = await criarUm();
    chamadas = [];
    for (const indice of ['-1', '99', 'abc', '1.5']) {
      const r = await arquivo(pedirLeitura(`/v1/videos/${corpo.id}/content?index=${indice}`), contexto(corpo.id));
      expect(r.status, indice).toBe(400);
    }
    expect(chamadas).toHaveLength(0);
  });

  it('o provedor não tem o arquivo (404): o cliente recebe 404, não a mensagem do provedor', async () => {
    const { corpo } = await criarUm();
    await db().videoJob.update({ where: { id: corpo.id }, data: { pollingUrl: 'https://openrouter.ai/api/v1/videos/outro-job' } });
    const r = await arquivo(pedirLeitura(`/v1/videos/${corpo.id}/content`), contexto(corpo.id));
    expect(r.status).toBe(404);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('video_sem_resposta');
  });
});

describe('quem enxerga o vídeo', () => {
  it('outra chave recebe 404 (como se não existisse), em consulta e em download; sem chave, 401', async () => {
    const { corpo } = await criarUm();
    chamadas = [];
    const consulta = await consultar(pedirLeitura(`/v1/videos/${corpo.id}`, chaveB), contexto(corpo.id));
    expect(consulta.status).toBe(404);
    const baixa = await arquivo(pedirLeitura(`/v1/videos/${corpo.id}/content`, chaveB), contexto(corpo.id));
    expect(baixa.status).toBe(404);
    expect((await consultar(pedirLeitura(`/v1/videos/${corpo.id}`, null), contexto(corpo.id))).status).toBe(401);
    expect((await consultar(pedirLeitura('/v1/videos/vid_que_nao_existe'), contexto('vid_que_nao_existe'))).status).toBe(404);
    expect(chamadas).toHaveLength(0);
  });

  it('chave revogada depois de criar o vídeo: não consulta mais', async () => {
    const { corpo } = await criarUm();
    await db().apiKey.updateMany({ where: { name: 'A' }, data: { status: 'revoked' } });
    esquecerChaves();
    expect((await consultar(pedirLeitura(`/v1/videos/${corpo.id}`), contexto(corpo.id))).status).toBe(401);
  });
});

describe('endereço permitido', () => {
  it('só https, host do OpenRouter, sem porta nem credencial, no caminho da API de vídeo', () => {
    for (const ok of ['https://openrouter.ai/api/v1/videos/x', 'https://eu.openrouter.ai/api/v1/videos/x', 'https://us.openrouter.ai/api/v1/videos/x/content']) expect(enderecoDeVideoPermitido(ok), ok).not.toBeNull();
    for (const ruim of [
      'http://openrouter.ai/api/v1/videos/x',
      'https://openrouter.ai.evil.example/api/v1/videos/x',
      'https://evil.example/api/v1/videos/x',
      'https://user:senha@openrouter.ai/api/v1/videos/x',
      'https://openrouter.ai:8443/api/v1/videos/x',
      'https://openrouter.ai/api/v1/chat/completions',
      'https://127.0.0.1/api/v1/videos/x',
      'não é url',
      '',
      null,
    ]) {
      expect(enderecoDeVideoPermitido(ruim), String(ruim)).toBeNull();
    }
  });
});

describe('faxina', () => {
  it('apaga o vídeo com mais de 30 dias e guarda o recente', async () => {
    const { corpo } = await criarUm();
    expect(await faxinaDosVideos(Date.now())).toBe(0);
    expect(await faxinaDosVideos(Date.now() + 31 * 86_400_000)).toBe(1);
    expect(await db().videoJob.findUnique({ where: { id: corpo.id } })).toBeNull();
  });
});
