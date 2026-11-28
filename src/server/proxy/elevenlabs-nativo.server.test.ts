// Passagem nativa do ElevenLabs (`/v1/elevenlabs/*`), de ponta a ponta pela rota: corpo e consulta crus, cabeçalhos
// que seguem e os que ficam, erro do pedido intacto, troca de conta só na geração, nível da chave e caminho conferido.
// O `fetch` para api.elevenlabs.io é trocado por respostas de mentira: nenhuma chamada real.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, POST } from '@/app/api/v1/elevenlabs/[...caminho]/route';
import type { NivelElevenLabs } from '@/engine/esquemas';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { lerCaminhoElevenLabs } from './elevenlabs';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const AUDIO = Uint8Array.from({ length: 4096 }, (_, i) => i % 251);
type Chamada = { url: URL; metodo: string; cabecalhos: Headers; corpo: ArrayBuffer | null };
let chamadas: Chamada[] = [];
const fetchDeVerdade = globalThis.fetch;

/**
 * O ElevenLabs de mentira. `xi-chave-boa` atende; `xi-chave-cheia` responde 429 na fala e 503 no resto; a
 * `xi-chave-restrita` não lê vozes (401 por permissão).
 */
async function elevenLabsFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname !== 'api.elevenlabs.io') return fetchDeVerdade(entrada, init);
  const cabecalhos = new Headers(init?.headers);
  const metodo = init?.method ?? 'GET';
  const corpo = init?.body instanceof ArrayBuffer ? init.body : null;
  chamadas.push({ url, metodo, cabecalhos, corpo });
  const chave = cabecalhos.get('xi-api-key');
  if (chave === 'xi-chave-cheia') {
    return url.pathname.startsWith('/v1/text-to-speech/')
      ? Response.json({ detail: { status: 'too_many_concurrent_requests', message: 'Too many concurrent requests' } }, { status: 429, headers: { 'retry-after': '20' } })
      : Response.json({ detail: { status: 'server_error', message: 'Service unavailable' } }, { status: 503 });
  }
  if (chave === 'xi-chave-restrita' && url.pathname === '/v1/voices') {
    return Response.json({ detail: { status: 'missing_permissions', message: 'The API key you used is missing the permission voices_read to execute this operation.' } }, { status: 401 });
  }
  if (metodo === 'POST' && url.pathname.startsWith('/v1/text-to-speech/')) {
    return new Response(AUDIO, { headers: { 'content-type': 'audio/mpeg', 'character-cost': '5', 'set-cookie': 'sessao=1' } });
  }
  if (metodo === 'POST' && url.pathname === '/v1/speech-to-text') {
    return Response.json({ tipo: cabecalhos.get('content-type'), bytes: corpo?.byteLength ?? 0 });
  }
  if (metodo === 'POST' && url.pathname === '/v1/sound-generation') {
    const pedido = corpo ? (JSON.parse(new TextDecoder().decode(corpo)) as { text?: string }) : {};
    if (!pedido.text) return Response.json({ detail: [{ loc: ['body', 'text'], msg: 'Field required', type: 'missing' }] }, { status: 422 });
    return new Response(AUDIO, { headers: { 'content-type': 'audio/mpeg' } });
  }
  if (metodo === 'GET' && url.pathname === '/v1/voices') return Response.json({ voices: [{ voice_id: 'voz-1', name: 'Rachel' }] });
  if (metodo === 'POST' && url.pathname === '/v1/voices/add') return Response.json({ voice_id: 'nova', requires_verification: false });
  if (metodo === 'DELETE' && url.pathname.startsWith('/v1/voices/')) return Response.json({ status: 'ok' });
  if (url.pathname === '/v1/desvio') return new Response(null, { status: 302, headers: { location: 'https://outro.exemplo.com/' } });
  return Response.json({ detail: 'rota desconhecida' }, { status: 404 });
}

async function criarConta(id: string, apiKey: string, prioridade: number) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId: 'el', alias: id, label: id, priority: prioridade, credentials: Uint8Array.from(dados), dataKeyId } });
}

/** Uma chave do roteador com o nível pedido da API nativa (e o cliente podendo escolher a conta). */
async function chaveDoRoteador(nivel: NivelElevenLabs): Promise<string> {
  const gerada = gerarChaveDeApi();
  await db().apiKey.create({
    data: {
      name: `nivel-${nivel}`,
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      scope: { providers: { el: { mode: 'all' } }, clientSelect: true },
      models: { mode: 'list', list: ['cc/claude-opus-5-5'] },
      limits: {},
      security: { elevenlabs: nivel },
    },
  });
  return gerada.valor;
}

/** Um pedido à rota, como o SDK manda: a chave do roteador em `xi-api-key`. */
function pedido(metodo: string, caminho: string, chave: string, opcoes: { corpo?: BodyInit; cabecalhos?: Record<string, string> } = {}) {
  return new Request(`http://127.0.0.1/v1/elevenlabs/${caminho}`, { method: metodo, headers: { 'xi-api-key': chave, ...opcoes.cabecalhos }, body: opcoes.corpo });
}
const segmentos = (caminho: string) => ({ params: Promise.resolve({ caminho: caminho.split('?')[0]!.split('/') }) });
const chamar = (handler: typeof GET, metodo: string, caminho: string, chave: string, opcoes?: Parameters<typeof pedido>[3]) => handler(pedido(metodo, caminho, chave, opcoes), segmentos(caminho));

async function contaAgora(id: string) {
  return estadoVivo()
    .sobrepor((await obterFoto()).foto, Date.now())
    .contas.find((c) => c.id === id)!;
}

let tudo = '';
let gerar = '';
let desligada = '';

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "Rule", "Settings", "AuditLog" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({ data: { id: 'el', upstreamId: 'elevenlabs', name: 'ElevenLabs', kind: 'apikey', strategy: 'priority', models: ['eleven_v4'] } });
  await criarConta('voz', 'xi-chave-boa', 1);
  await criarConta('cheia', 'xi-chave-cheia', 2);
  await criarConta('restrita', 'xi-chave-restrita', 3);
  tudo = await chaveDoRoteador('tudo');
  gerar = await chaveDoRoteador('gerar');
  desligada = await chaveDoRoteador('desligado');
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  for (const id of ['voz', 'cheia', 'restrita']) estadoVivo().esquecer(id);
  chamadas = [];
  vi.stubGlobal('fetch', elevenLabsFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

describe('passagem nativa do ElevenLabs', () => {
  it('fala: corpo e consulta crus, a chave da CONTA vai ao provedor e a do roteador fica', async () => {
    const corpo = JSON.stringify({ text: 'Olá', model_id: 'eleven_v4' });
    const r = await chamar(POST, 'POST', 'v1/text-to-speech/voz-1?output_format=mp3_44100_128', tudo, {
      corpo,
      cabecalhos: { 'content-type': 'application/json', cookie: 'painel=1', 'x-mr-session': 's1', 'x-forwarded-for': '10.0.0.9', 'x-fern-sdk-name': 'elevenlabs' },
    });
    expect(r.status).toBe(200);
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(AUDIO);
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect(r.headers.get('character-cost')).toBe('5');
    expect(r.headers.get('set-cookie')).toBeNull();
    expect(r.headers.get('x-mr-served')).toBe('el@voz text-to-speech.post');

    const [ida] = chamadas;
    expect(ida!.url.toString()).toBe('https://api.elevenlabs.io/v1/text-to-speech/voz-1?output_format=mp3_44100_128');
    expect(ida!.cabecalhos.get('xi-api-key')).toBe('xi-chave-boa');
    expect(ida!.cabecalhos.get('content-type')).toBe('application/json');
    for (const nome of ['cookie', 'authorization', 'x-mr-session', 'x-forwarded-for', 'x-fern-sdk-name']) expect(ida!.cabecalhos.get(nome)).toBeNull();
    expect(new TextDecoder().decode(ida!.corpo!)).toBe(corpo);

    await descarregarRegistros();
    expect(await db().requestLog.findFirstOrThrow()).toMatchObject({ endpoint: '/v1/elevenlabs', requestedModel: 'el/text-to-speech.post', status: 200, servedAccountId: 'voz', inputTokens: null, costUsd: null });
  });

  it('multipart: o formulário segue byte a byte, com o boundary', async () => {
    const formulario = new FormData();
    formulario.append('model_id', 'scribe_v1');
    formulario.append('file', new File([AUDIO], 'fala.mp3', { type: 'audio/mpeg' }));
    const req = pedido('POST', 'v1/speech-to-text', tudo, { corpo: formulario });
    const enviado = await req.clone().arrayBuffer();
    const r = await POST(req, segmentos('v1/speech-to-text'));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ tipo: req.headers.get('content-type'), bytes: enviado.byteLength });
    expect(new Uint8Array(chamadas[0]!.corpo!)).toEqual(new Uint8Array(enviado));
  });

  it('erro do pedido (422) volta intacto, sem marcar a conta e sem chamar outra', async () => {
    const r = await chamar(POST, 'POST', 'v1/sound-generation', tudo, { corpo: '{}', cabecalhos: { 'content-type': 'application/json' } });
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ detail: [{ loc: ['body', 'text'], msg: 'Field required', type: 'missing' }] });
    expect(chamadas).toHaveLength(1);
    expect((await contaAgora('voz')).status).toBe('ok');
  });

  it('geração: 429 numa conta passa para a próxima, e só aquele serviço espera na conta cheia', async () => {
    await db().account.update({ where: { id: 'cheia' }, data: { priority: 0 } });
    invalidarFoto();
    const r = await chamar(POST, 'POST', 'v1/text-to-speech/voz-1', tudo, { corpo: '{"text":"Oi"}', cabecalhos: { 'content-type': 'application/json' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('el@voz text-to-speech.post');
    expect(chamadas.map((c) => c.cabecalhos.get('xi-api-key'))).toEqual(['xi-chave-cheia', 'xi-chave-boa']);
    // O corpo repetido na outra conta é o mesmo.
    expect(new TextDecoder().decode(chamadas[1]!.corpo!)).toBe('{"text":"Oi"}');
    const cheia = await contaAgora('cheia');
    expect(Object.keys(cheia.esperasPorModelo)).toEqual(['text-to-speech.post']);
  });

  it('criar (POST fora da geração): uma tentativa só, nunca repete em outra conta', async () => {
    await db().account.update({ where: { id: 'cheia' }, data: { priority: 0 } });
    invalidarFoto();
    const r = await chamar(POST, 'POST', 'v1/voices/add', tudo, { corpo: 'x', cabecalhos: { 'content-type': 'text/plain' } });
    expect(r.status).toBe(503);
    expect(chamadas).toHaveLength(1);
    expect(await r.json()).toMatchObject({ detail: { status: 'upstream_5xx' } });
  });

  it('X-MR-Accounts fixa a conta', async () => {
    const r = await chamar(GET, 'GET', 'v1/voices', tudo, { cabecalhos: { 'x-mr-accounts': 'restrita' } });
    // A restrita não lê vozes: o 401 por permissão volta como veio, e a conta não entra em espera nem pede login.
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ detail: { status: 'missing_permissions' } });
    expect(chamadas.map((c) => c.cabecalhos.get('xi-api-key'))).toEqual(['xi-chave-restrita']);
    const restrita = await contaAgora('restrita');
    expect(restrita.status).toBe('ok');
    expect(restrita.esperasPorModelo).toEqual({});
  });

  it('redirecionamento do provedor não é seguido', async () => {
    const r = await chamar(GET, 'GET', 'v1/desvio', tudo);
    expect(r.status).toBe(502);
    expect(chamadas).toHaveLength(1);
  });
});

describe('nível da chave', () => {
  it('desligado (o padrão) recusa com 403, no formato do ElevenLabs, sem chamar o provedor', async () => {
    const r = await chamar(GET, 'GET', 'v1/voices', desligada);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ detail: { status: 'elevenlabs_desligado' } });
    expect(chamadas).toHaveLength(0);
  });

  it('"Só gerar" lê e gera, mas não cria nem apaga', async () => {
    expect((await chamar(GET, 'GET', 'v1/voices', gerar)).status).toBe(200);
    expect((await chamar(POST, 'POST', 'v1/text-to-speech/voz-1', gerar, { corpo: '{"text":"Oi"}', cabecalhos: { 'content-type': 'application/json' } })).status).toBe(200);
    const apagar = await chamar(DELETE, 'DELETE', 'v1/voices/voz-1', gerar);
    expect(apagar.status).toBe(403);
    expect(await apagar.json()).toMatchObject({ detail: { status: 'elevenlabs_so_geracao' } });
    expect((await chamar(POST, 'POST', 'v1/voices/add', gerar, { corpo: 'x' })).status).toBe(403);
    expect(chamadas).toHaveLength(2);
  });

  it('"Tudo" apaga', async () => {
    const r = await chamar(DELETE, 'DELETE', 'v1/voices/voz-1', tudo);
    expect(r.status).toBe(200);
    expect(chamadas[0]).toMatchObject({ metodo: 'DELETE' });
    expect(chamadas[0]!.url.pathname).toBe('/v1/voices/voz-1');
  });

  it('a lista de modelos da chave não vale na passagem nativa (só o nível)', async () => {
    // A chave "tudo" só libera cc/claude-opus-5-5 na lista de modelos, e mesmo assim gera fala aqui.
    expect((await chamar(GET, 'GET', 'v1/voices', tudo)).status).toBe(200);
  });

  it('sem chave: 401 dizendo onde ela vai', async () => {
    const r = await GET(new Request('http://127.0.0.1/v1/elevenlabs/v1/voices'), segmentos('v1/voices'));
    expect(r.status).toBe(401);
    expect(((await r.json()) as { detail: { message: string } }).detail.message).toContain('xi-api-key');
  });
});

describe('caminho', () => {
  it('monta o caminho só dentro da API, com a versão na frente', () => {
    expect(lerCaminhoElevenLabs(['v1', 'text-to-speech', 'voz 1'])).toEqual({ erro: 'Caminho inválido para a API do ElevenLabs.' });
    expect(lerCaminhoElevenLabs(['v1', 'text-to-speech', 'voz-1', 'stream'])).toEqual({ caminho: '/v1/text-to-speech/voz-1/stream', recurso: 'text-to-speech', geracao: true, emStream: true });
    expect(lerCaminhoElevenLabs(['v2', 'voices'])).toMatchObject({ caminho: '/v2/voices', geracao: false });
    for (const ruim of [['v1', '..', 'admin'], ['v1', ''], ['v1', 'a/b'], ['..', 'v1'], ['api', 'voices'], ['v1']]) expect(lerCaminhoElevenLabs(ruim)).toHaveProperty('erro');
  });

  it('pela rota, caminho ruim volta 400 sem chamar o provedor', async () => {
    const r = await GET(pedido('GET', 'v1/..', tudo), { params: Promise.resolve({ caminho: ['v1', '..'] }) });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ detail: { status: 'caminho_invalido' } });
    expect(chamadas).toHaveLength(0);
  });
});
