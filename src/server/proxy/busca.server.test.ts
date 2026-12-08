// Busca na web de ponta a ponta: POST /v1/search → chave → plano (serviço sem modelo) → motor do 9router → provedor de mentira
// → registro. O GLM (API própria, MCP do Z.ai) e o Perplexity (conversa com busca) respondem por um `fetch` trocado: nenhuma
// chamada real. Cobre o que o cliente vê: escolha pelo prefixo, ordem e failover, chave com lista de modelos, consulta
// ausente e rota sem conta que busque.
import { randomBytes } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as buscar } from '@/app/api/v1/search/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

// `fetchPublic` resolve o nome no DNS antes de chamar; aqui ele só repassa ao `fetch` trocado.
vi.mock('@/shared/utils/ssrfGuard.js', async (original) => ({
  ...(await original<object>()),
  fetchPublic: (url: string, init?: RequestInit) => fetch(url, init),
}));

const fetchDeVerdade = globalThis.fetch;
let chamadas: string[] = [];
let glmResponde: 'ok' | 'erro' = 'ok';
let chave = '';

async function buscadoresDeMentira(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname === 'api.z.ai') {
    chamadas.push('glm');
    if (glmResponde === 'erro') return Response.json({ error: 'indisponivel' }, { status: 500 });
    const resultados = [{ title: 'Do GLM', link: 'https://exemplo.com/glm', content: 'Achado pelo GLM.' }];
    return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify({ results: resultados }) }] } });
  }
  if (url.hostname.endsWith('perplexity.ai')) {
    chamadas.push('pplx');
    return Response.json({ choices: [{ message: { content: 'Achado pelo Perplexity.' } }], citations: ['https://exemplo.com/pplx'] });
  }
  return fetchDeVerdade(entrada, init);
}

async function criarConta(provedor: string, upstreamId: string, kind: string, prioridade: number) {
  await db().provider.create({ data: { id: provedor, upstreamId, name: provedor, kind, strategy: 'priority', models: [], config: provedor === 'fa' ? { baseUrl: 'http://127.0.0.1:1/v1' } : {} } });
  const id = `conta-${provedor}`;
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: `chave-${provedor}` });
  await db().account.create({ data: { id, providerId: provedor, alias: 'boa', label: 'boa', priority: prioridade, credentials: Uint8Array.from(dados), dataKeyId } });
}

async function criarChave(provedores: string[], modelos: Prisma.InputJsonObject = { mode: 'all' }) {
  const gerada = gerarChaveDeApi();
  await db().apiKey.create({
    data: {
      name: `teste-${provedores.join('-')}`,
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      scope: { providers: Object.fromEntries(provedores.map((p) => [p, { mode: 'all' }])) },
      models: modelos,
      limits: {},
      security: {},
    },
  });
  esquecerChaves();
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
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  // O GLM vem primeiro na prioridade; o `fa` é um provedor de conversa comum (não busca) só para provar que fica de fora.
  await criarConta('glm', 'glm', 'oauth', 1);
  await criarConta('pplx', 'perplexity', 'apikey', 2);
  await criarConta('fa', 'openai-compatible-chat-fa', 'apikey', 3);
  chave = await criarChave(['glm', 'pplx', 'fa']);
  invalidarFoto();
  esquecerCredencial();
  zerarLimitador();
  for (const id of ['conta-glm', 'conta-pplx', 'conta-fa']) estadoVivo().esquecer(id);
  chamadas = [];
  glmResponde = 'ok';
  vi.stubGlobal('fetch', buscadoresDeMentira);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

function pedir(corpo: unknown, bearer = chave) {
  return new Request('http://127.0.0.1:20140/v1/search', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'teste/1.0', authorization: `Bearer ${bearer}` }, body: JSON.stringify(corpo) });
}

async function ultimoRegistro() {
  await descarregarRegistros();
  return db().requestLog.findFirstOrThrow({ orderBy: { at: 'desc' } });
}

describe('POST /v1/search', () => {
  it('sem `model`: a primeira conta da rota que busca atende (o provedor de conversa fica de fora)', async () => {
    const r = await buscar(pedir({ query: 'marreira router' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('glm@boa search');
    const corpo = (await r.json()) as { results: Array<{ url: string; title: string }> };
    expect(corpo.results[0]).toMatchObject({ title: 'Do GLM', url: 'https://exemplo.com/glm' });
    expect(chamadas).toEqual(['glm']);
    expect(await ultimoRegistro()).toMatchObject({ endpoint: '/v1/search', status: 200, servedAccountId: 'conta-glm', stream: false });
  });

  it('o prefixo escolhe o provedor: pplx/search vai ao Perplexity', async () => {
    const r = await buscar(pedir({ model: 'pplx/search', query: 'marreira router' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('pplx@boa search');
    expect(((await r.json()) as { results: Array<{ url: string }> }).results.map((x) => x.url)).toContain('https://exemplo.com/pplx');
    expect(chamadas).toEqual(['pplx']);
  });

  it('o GLM fora do ar: o pedido passa para a próxima conta que busca, e o registro guarda a falha do GLM e o acerto do Perplexity', async () => {
    glmResponde = 'erro';
    const r = await buscar(pedir({ query: 'marreira router' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('pplx@boa search');
    // O GLM leva as "novas tentativas" do provedor (5xx repete na mesma conta) antes de a rota passar à próxima.
    expect(chamadas[0]).toBe('glm');
    expect(chamadas.at(-1)).toBe('pplx');
    expect(chamadas.filter((c) => c === 'pplx')).toHaveLength(1);
    await descarregarRegistros();
    const tentativas = await db().requestAttempt.findMany({ orderBy: { position: 'asc' }, select: { accountId: true, outcome: true, status: true } });
    expect(tentativas.at(0)).toMatchObject({ accountId: 'conta-glm', outcome: 'failed', status: 500 });
    expect(tentativas.at(-1)).toMatchObject({ accountId: 'conta-pplx', outcome: 'ok' });
  });

  it('chave com lista de modelos também busca: "search" não é modelo, quem decide é o escopo de provedores', async () => {
    const restrita = await criarChave(['glm'], { mode: 'list', list: ['gpt-5'], combos: [] });
    const r = await buscar(pedir({ query: 'marreira router' }, restrita));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('glm@boa search');
  });

  it('sem `query`: 400 que diz o que falta, sem chamar provedor', async () => {
    const r = await buscar(pedir({ model: 'glm/search' }));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('consulta_ausente');
    const vazia = await buscar(pedir({ query: '   ' }));
    expect(vazia.status).toBe(400);
    expect(chamadas).toHaveLength(0);
  });

  it('chave sem nenhum provedor que busque: 400 servico_sem_provedor', async () => {
    const soConversa = await criarChave(['fa']);
    const r = await buscar(pedir({ query: 'marreira router' }, soConversa));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('servico_sem_provedor');
    expect(chamadas).toHaveLength(0);
  });

  it('chave inválida: 401, como em toda rota', async () => {
    const r = await buscar(pedir({ query: 'x' }, 'mr-chave-que-nao-existe'));
    expect(r.status).toBe(401);
  });
});
