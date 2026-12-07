// As abas de teste do Simulador (busca, imagem, vídeo): o pedido passa pelo roteador de verdade com a chave escolhida. O GLM e o
// OpenRouter respondem por um `fetch` trocado (nenhuma chamada real).
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { zerarLimitador } from '@/server/proxy/limitador';
import { descarregarRegistros } from '@/server/proxy/registro';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { Recusa } from './acao';
import { detalheDoProvedor } from './provedores';
import { andamentoDoVideoDeTeste, buscarDeTeste, criarVideoDeTeste, gerarImagemDeTeste, origemDaImagem, provedoresDeBusca } from './teste-de-midia';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

// `fetchPublic` resolve o nome no DNS antes de chamar; aqui ele só repassa ao `fetch` trocado.
vi.mock('@/shared/utils/ssrfGuard.js', async (original) => ({
  ...(await original<object>()),
  fetchPublic: (url: string, init?: RequestInit) => fetch(url, init),
}));

const dono = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner' as const, doisFatores: true, ip: '127.0.0.1' };
const fetchDeVerdade = globalThis.fetch;
let andamento: 'in_progress' | 'completed' = 'in_progress';
let chaveId = '';

async function provedoresDeMentira(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname === 'api.z.ai') {
    const resultados = [{ title: 'Do GLM', link: 'https://exemplo.com/glm', content: 'Achado pelo GLM.' }];
    return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify({ results: resultados }) }] } });
  }
  if (url.hostname.endsWith('openrouter.ai')) {
    if (init?.method === 'POST') return Response.json({ id: 'job-1', polling_url: 'https://openrouter.ai/api/v1/videos/job-1', status: 'pending' }, { status: 202 });
    if (andamento === 'in_progress') return Response.json({ id: 'job-1', status: 'in_progress' });
    return Response.json({ id: 'job-1', status: 'completed', unsigned_urls: ['https://openrouter.ai/api/v1/videos/job-1/content?index=0'], usage: { cost: 0.4 } });
  }
  return fetchDeVerdade(entrada, init);
}

async function criarConta(provedor: string, upstreamId: string, kind: string, prioridade: number) {
  await db().provider.create({ data: { id: provedor, upstreamId, name: provedor, kind, strategy: 'priority', models: [], config: provedor === 'fa' ? { baseUrl: 'http://127.0.0.1:1/v1' } : {} } });
  const id = `conta-${provedor}`;
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: `chave-${provedor}` });
  await db().account.create({ data: { id, providerId: provedor, alias: 'boa', label: 'boa', priority: prioridade, credentials: Uint8Array.from(dados), dataKeyId } });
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
  await criarConta('glm', 'glm', 'oauth', 1);
  await criarConta('openrouter', 'openrouter', 'apikey', 2);
  await criarConta('fa', 'openai-compatible-chat-fa', 'apikey', 3);
  const linha = await db().apiKey.create({
    data: { name: 'teste', prefix: 'mr-teste', last4: '0000', hash: `hash-${randomBytes(8).toString('hex')}`, scope: { providers: { glm: { mode: 'all' }, openrouter: { mode: 'all' }, fa: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  chaveId = linha.id;
  esquecerChaves();
  invalidarFoto();
  esquecerCredencial();
  zerarLimitador();
  for (const id of ['conta-glm', 'conta-openrouter', 'conta-fa']) estadoVivo().esquecer(id);
  andamento = 'in_progress';
  vi.stubGlobal('fetch', provedoresDeMentira);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

describe('busca de teste', () => {
  it('passa pelo roteador com a chave escolhida e devolve as fontes e a conta que serviu', async () => {
    const r = await buscarDeTeste({ chave: chaveId, provedor: '', consulta: 'marreira router' }, dono);
    expect(r).toMatchObject({ ok: true, status: 200, conta: 'glm@boa', resultados: [{ titulo: 'Do GLM', url: 'https://exemplo.com/glm', trecho: 'Achado pelo GLM.' }] });
    expect(r.requisicaoId).toBeTruthy();
    expect(await db().requestLog.findFirstOrThrow({ where: { endpoint: '/v1/search' } })).toMatchObject({ status: 200, userAgent: 'marreira-router-painel/teste-de-midia' });
  });

  it('o provedor escolhido que não busca devolve o 400 do roteador, sem estourar', async () => {
    const r = await buscarDeTeste({ chave: chaveId, provedor: 'fa', consulta: 'x' }, dono);
    expect(r).toMatchObject({ ok: false, status: 400, resultados: [] });
    expect(r.mensagem).toBeTruthy();
  });

  it('a lista do seletor tem só os provedores conectados que fazem busca', async () => {
    expect(await provedoresDeBusca()).toEqual([{ id: 'glm', nome: 'glm' }]);
  });
});

describe('vídeo de teste', () => {
  it('cria o job, acompanha pelo id e, pronto, informa o custo', async () => {
    const criado = await criarVideoDeTeste({ chave: chaveId, modelo: 'openrouter/google/veo-3.1', descricao: 'um gato' }, dono);
    expect(criado).toMatchObject({ ok: true, status: 202, andamento: 'pending', conta: 'openrouter@boa' });
    expect(criado.id).toMatch(/^vid_/);
    const id = criado.id as string;
    expect(await andamentoDoVideoDeTeste({ id })).toMatchObject({ ok: true, status: 'in_progress', pronto: false, custoUsd: null });
    andamento = 'completed';
    expect(await andamentoDoVideoDeTeste({ id })).toMatchObject({ ok: true, status: 'completed', pronto: true, custoUsd: 0.4 });
  });

  it('id que não existe: não é pronto, sem estourar', async () => {
    expect(await andamentoDoVideoDeTeste({ id: 'vid_nao_existe' })).toMatchObject({ ok: false, status: 'not_found', pronto: false });
  });
});

describe('imagem de teste', () => {
  it('provedor que não gera imagem: 400 do roteador, sem figura', async () => {
    const r = await gerarImagemDeTeste({ chave: chaveId, modelo: 'fa/desenho', descricao: 'um gato' }, dono);
    expect(r).toMatchObject({ ok: false, status: 400, imagem: null });
  });

  it('só figura segura vira `src`: base64 ou http(s); javascript:, file: e data:text/html ficam de fora', () => {
    expect(origemDaImagem({ b64_json: 'iVBORw0KGgo=' })).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(origemDaImagem({ url: 'https://cdn.exemplo.com/a.png' })).toBe('https://cdn.exemplo.com/a.png');
    for (const ruim of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html;base64,PHNjcmlwdD4=', '//exemplo.com/a.png', '']) expect(origemDaImagem({ url: ruim }), ruim).toBeNull();
    expect(origemDaImagem(null)).toBeNull();
  });
});

describe('chave', () => {
  it('revogada ou inexistente: a recusa de sempre da conversa de teste', async () => {
    await db().apiKey.update({ where: { id: chaveId }, data: { status: 'revoked' } });
    await expect(buscarDeTeste({ chave: chaveId, provedor: '', consulta: 'x' }, dono)).rejects.toMatchObject({ codigo: 'conversaChaveRevogada' });
    await expect(buscarDeTeste({ chave: 'nao-existe', provedor: '', consulta: 'x' }, dono)).rejects.toBeInstanceOf(Recusa);
  });
});

describe('o que cada provedor faz (cartão do provedor)', () => {
  it('lista os serviços que o roteador atende além da conversa', async () => {
    expect((await detalheDoProvedor('glm'))?.servicos).toEqual(['busca']);
    expect((await detalheDoProvedor('openrouter'))?.servicos).toEqual(expect.arrayContaining(['embeddings', 'imagem', 'video']));
    // Compatível com OpenAI faz embeddings (o teste de mídia os serve por ele), mas não busca nem vídeo.
    expect((await detalheDoProvedor('fa'))?.servicos).toEqual(['embeddings']);
  });
});
