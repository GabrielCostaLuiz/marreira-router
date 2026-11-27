// ElevenLabs por chave de API, de ponta a ponta: catálogo, fala e transcrição pelas rotas do proxy, serviço que ele não
// faz recusado, e "Testar conta" pela lista de vozes (sem gastar crédito). O `fetch` para api.elevenlabs.io é trocado
// por respostas de mentira: nenhuma chamada real.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as fala } from '@/app/api/v1/audio/speech/route';
import { POST as transcricao } from '@/app/api/v1/audio/transcriptions/route';
import { POST as embeddings } from '@/app/api/v1/embeddings/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { testarConta } from '@/server/painel/testar-conta';
import { itemDoCatalogo } from '@/upstream/catalogo';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

// "ID3…" e 2 KB: o adaptador do motor recusa áudio com menos de 1 KB como vazio.
const AUDIO = Uint8Array.from({ length: 2048 }, (_, i) => [0x49, 0x44, 0x33][i] ?? i % 251);
type Chamada = { url: string; metodo: string; cabecalhos: Headers; corpo: unknown };
let chamadas: Chamada[] = [];
let chave = '';
const dono = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner' as const, doisFatores: true, ip: '127.0.0.1' };
const fetchDeVerdade = globalThis.fetch;

/** O ElevenLabs de mentira: vozes, fala e transcrição; a chave `xi-chave-morta` responde 401. */
async function elevenLabsFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname !== 'api.elevenlabs.io') return fetchDeVerdade(entrada, init);
  const cabecalhos = new Headers(init?.headers);
  chamadas.push({ url: url.toString(), metodo: init?.method ?? 'GET', cabecalhos, corpo: init?.body });
  if (cabecalhos.get('xi-api-key') === 'xi-chave-morta') return Response.json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, { status: 401 });
  if (url.pathname === '/v1/voices') return Response.json({ voices: [{ voice_id: 'voz-1', name: 'Rachel', labels: { language: 'pt' } }, { voice_id: 'voz-2', name: 'Adam' }] });
  if (url.pathname.startsWith('/v1/text-to-speech/')) return new Response(AUDIO, { headers: { 'content-type': 'audio/mpeg' } });
  if (url.pathname === '/v1/speech-to-text') return Response.json({ text: 'olá mundo', language_code: 'por' });
  return Response.json({ detail: 'rota desconhecida' }, { status: 404 });
}

async function criarConta(id: string, apiKey: string) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId: 'el', alias: id, label: id, priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings", "AuditLog" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  const item = itemDoCatalogo('elevenlabs');
  await db().provider.create({ data: { id: 'el', upstreamId: 'elevenlabs', name: 'ElevenLabs', kind: 'apikey', strategy: 'priority', models: item?.modelos.map((m) => m.id) ?? [] } });
  await criarConta('voz', 'xi-chave-boa');
  await criarConta('morta', 'xi-chave-morta');
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { el: { mode: 'all' } }, clientSelect: true }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  for (const id of ['voz', 'morta']) estadoVivo().esquecer(id);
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


describe('ElevenLabs por chave de API', () => {
  it('entra no catálogo: só mídia, conecta por chave, com os modelos de fala e de transcrição', () => {
    const item = itemDoCatalogo('elevenlabs');
    expect(item).toMatchObject({ prefixo: 'el', soMidia: true, metodos: ['chave'], pendente: null });
    expect(item?.modelos.map((m) => m.id)).toEqual(expect.arrayContaining(['scribe_v1', 'eleven_v4']));
    expect(itemDoCatalogo('deepgram')).toBeNull(); // os outros só de mídia entram um a um, conferidos
  });

  it('fala: /v1/audio/speech devolve o áudio, com a voz do campo `voice`', async () => {
    const r = await fala(
      new Request('http://127.0.0.1/v1/audio/speech', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: 'el/eleven_v4@voz', input: 'Olá', voice: 'voz-1' }),
      }),
    );
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mp3');
    expect(r.headers.get('x-mr-served')).toBe('el@voz eleven_v4');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(AUDIO);
    const chamada = chamadas.find((c) => c.url.includes('/text-to-speech/'));
    expect(chamada?.url).toContain('/v1/text-to-speech/voz-1');
    expect(JSON.parse(String(chamada?.corpo))).toMatchObject({ text: 'Olá', model_id: 'eleven_v4' });
    await descarregarRegistros();
    expect(await db().requestLog.findFirstOrThrow()).toMatchObject({ endpoint: '/v1/audio/speech', status: 200, servedAccountId: 'voz', inputTokens: null });
  });

  it('transcrição: /v1/audio/transcriptions em multipart, com o modelo do provedor no formulário', async () => {
    const formulario = new FormData();
    formulario.append('model', 'el/scribe_v1@voz');
    formulario.append('file', new File([AUDIO], 'fala.mp3', { type: 'audio/mpeg' }));
    const r = await transcricao(new Request('http://127.0.0.1/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${chave}` }, body: formulario }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ text: 'olá mundo' });
    const chamada = chamadas.find((c) => c.url.endsWith('/v1/speech-to-text'));
    const enviado = chamada?.corpo as FormData;
    expect(enviado.get('model_id')).toBe('scribe_v1');
    expect(enviado.get('file')).toBeTruthy();
  });

  it('serviço que ele não faz: 400 com o motivo, sem chamar o ElevenLabs', async () => {
    const r = await embeddings(new Request('http://127.0.0.1/v1/embeddings', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` }, body: JSON.stringify({ model: 'el/scribe_v1', input: 'x' }) }));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('servico_sem_provedor');
    expect(chamadas).toHaveLength(0);
  });

  it('Testar conta: lista as vozes (sem gastar crédito) e nunca manda conversa', async () => {
    const t = await testarConta('voz', dono);
    expect(t).toMatchObject({ ok: true, ref: 'el@voz', vozes: [{ id: 'voz-1', nome: 'Rachel', idioma: 'pt' }, { id: 'voz-2', nome: 'Adam', idioma: null }] });
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(['/v1/voices']);
  });

  it('Testar conta com chave recusada: a conta sai da rota pedindo credencial nova', async () => {
    const t = await testarConta('morta', dono);
    expect(t).toMatchObject({ ok: false, status: 401, mensagem: 'Invalid API key', pedeLogin: true });
  });
});
