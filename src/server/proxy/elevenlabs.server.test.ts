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
import { invalidarFoto, obterFoto } from '@/server/foto';
import { Recusa } from '@/server/painel/acao';
import { esquecerListasDeModelos, modelosDeTodosOsProvedores, modelosDoProvedor, testarModelo } from '@/server/painel/modelos-do-provedor';
import { testarConta } from '@/server/painel/testar-conta';
import { apagarVoz, clonarVoz, desenharVoz, esquecerVozes, listarVozes, salvarVozDesenhada } from '@/server/painel/vozes';
import { esquecerProvedoresSemLeitor, lerCotas } from '@/server/tarefas/cotas';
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

/** O 401 do ElevenLabs para chave restrita, sem a permissão do serviço pedido. */
const semPermissao = (permissao: string) =>
  Response.json({ detail: { status: 'missing_permissions', message: `The API key you used is missing the permission ${permissao} to execute this operation.` } }, { status: 401 });

/**
 * O ElevenLabs de mentira: vozes, fala e transcrição; a chave `xi-chave-morta` responde 401. A `xi-chave-restrita` só
 * tem a permissão de fala (o caso de produção de 27/11/2026): vozes, modelos e transcrição respondem 401 por permissão.
 */
async function elevenLabsFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname !== 'api.elevenlabs.io') return fetchDeVerdade(entrada, init);
  const cabecalhos = new Headers(init?.headers);
  chamadas.push({ url: url.toString(), metodo: init?.method ?? 'GET', cabecalhos, corpo: init?.body });
  if (cabecalhos.get('xi-api-key') === 'xi-chave-morta') return Response.json({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }, { status: 401 });
  if (cabecalhos.get('xi-api-key') === 'xi-chave-restrita') {
    if (url.pathname === '/v1/voices') return semPermissao('voices_read');
    if (url.pathname === '/v1/models') return semPermissao('models_read');
    if (url.pathname === '/v1/speech-to-text') return semPermissao('speech_to_text');
    if (url.pathname === '/v1/user/subscription') return semPermissao('user_read');
  }
  if (url.pathname === '/v1/user/subscription') return Response.json({ tier: 'creator', character_count: 12_300, character_limit: 100_000, next_character_count_reset_unix: 1_795_000_000 });
  if (init?.method === 'DELETE' && url.pathname.startsWith('/v1/voices/')) return Response.json({ status: 'ok' });
  // Prévias por descrição: uma boa, uma com tipo que não é áudio (vira audio/mpeg) e uma sem id (fica de fora).
  if (url.pathname === '/v1/text-to-voice/design')
    return Response.json({
      text: 'Texto que o ElevenLabs escreveu.',
      previews: [
        { generated_voice_id: 'g-1', audio_base_64: 'SUQz', media_type: 'audio/mpeg', duration_secs: 4.2 },
        { generated_voice_id: 'g-2', audio_base_64: 'SUQz', media_type: 'text/html' },
        { audio_base_64: 'SUQz' },
      ],
    });
  if (url.pathname === '/v1/text-to-voice') return Response.json({ voice_id: 'voz-nova' });
  if (url.pathname === '/v1/voices/add') return Response.json({ voice_id: 'voz-clonada', requires_verification: false });
  if (url.pathname === '/v1/voices')
    return Response.json({
      voices: [
        { voice_id: 'voz-1', name: 'Rachel', category: 'premade', labels: { language: 'pt' }, preview_url: 'https://storage.googleapis.com/eleven-public-prod/rachel.mp3' },
        { voice_id: 'voz-2', name: 'Adam', category: 'cloned', preview_url: 'javascript:alert(1)' },
        // Copiada da biblioteca: a categoria é a de quem publicou, e o ElevenLabs diz que não é da conta.
        { voice_id: 'voz-3', name: 'Chuck', category: 'professional', is_owner: false, labels: { language: 'en' } },
        { voice_id: 'voz-4', name: 'Minha PVC', category: 'professional', is_owner: true },
      ],
    });
  if (url.pathname.startsWith('/v1/text-to-speech/')) return new Response(AUDIO, { headers: { 'content-type': 'audio/mpeg' } });
  if (url.pathname === '/v1/speech-to-text') return Response.json({ text: 'olá mundo', language_code: 'por' });
  // Lista de modelos: os de fala e um só de conversão de voz (que o roteador não serve).
  if (url.pathname === '/v1/models')
    return Response.json([
      { model_id: 'eleven_multilingual_v2', name: 'Eleven Multilingual v2', can_do_text_to_speech: true, can_do_voice_conversion: false },
      { model_id: 'eleven_turbo_v2_5', name: 'Eleven Turbo v2.5', can_do_text_to_speech: true },
      { model_id: 'eleven_multilingual_sts_v2', name: 'Eleven Multilingual v2 (STS)', can_do_text_to_speech: false, can_do_voice_conversion: true },
    ]);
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
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings", "AuditLog" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  const item = itemDoCatalogo('elevenlabs');
  await db().provider.create({ data: { id: 'el', upstreamId: 'elevenlabs', name: 'ElevenLabs', kind: 'apikey', strategy: 'priority', models: item?.modelos.map((m) => m.id) ?? [] } });
  await criarConta('voz', 'xi-chave-boa');
  await criarConta('morta', 'xi-chave-morta');
  await criarConta('restrita', 'xi-chave-restrita');
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { el: { mode: 'all' } }, clientSelect: true }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  for (const id of ['voz', 'morta', 'restrita']) estadoVivo().esquecer(id);
  esquecerListasDeModelos();
  esquecerVozes();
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
    // A lista de FALA completa do motor (TTS_MODELS_CONFIG), não só o padrão do registro; cada um com o serviço.
    expect(item?.modelos).toEqual(
      expect.arrayContaining([
        { id: 'eleven_multilingual_v2', nome: 'Multilingual v2 (Stable)', servico: 'fala' },
        { id: 'eleven_flash_v2_5', nome: 'Flash v2.5 (Fastest, cheap)', servico: 'fala' },
        { id: 'scribe_v1', nome: 'Scribe v1', servico: 'transcricao' },
      ]),
    );
    expect(item?.modelos.filter((m) => m.id === 'eleven_v4')).toHaveLength(1);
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

  it('Testar conta: lista as vozes (sem gastar crédito), lê os créditos e nunca manda conversa', async () => {
    const t = await testarConta('voz', dono);
    expect(t).toMatchObject({ ok: true, ref: 'el@voz', vozes: [{ id: 'voz-1', nome: 'Rachel', idioma: 'pt' }, { id: 'voz-2', nome: 'Adam', idioma: null }, { id: 'voz-3' }, { id: 'voz-4' }] });
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(['/v1/voices', '/v1/user/subscription']);
    // Os créditos viram a janela da conta (com os números) e o plano vai para a conta.
    expect(t.ok && t.cota).toEqual([{ rotulo: 'Créditos', usadoPct: 12.3, renovaEm: new Date(1_795_000_000_000), usado: 12_300, total: 100_000 }]);
    expect(await db().quotaWindow.findMany({ where: { accountId: 'voz' }, select: { label: true, usedPct: true, used: true, total: true } })).toEqual([
      { label: 'Créditos', usedPct: 12.3, used: 12_300, total: 100_000 },
    ]);
    expect((await db().account.findUniqueOrThrow({ where: { id: 'voz' } })).plan).toBe('Creator');
  });

  it('cota com chave sem user_read: diz a permissão que falta e não cala a leitura das outras contas', async () => {
    const t = await testarConta('restrita', dono);
    expect(t.ok && t.semCota).toBe('Não foi possível ler a cota: a chave não tem a permissão user_read: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição');
    // Na tarefa de fundo, a recusa por permissão não marca o ElevenLabs como "sem leitor": a outra conta segue lida.
    esquecerProvedoresSemLeitor();
    await db().account.updateMany({ where: { id: { in: ['restrita', 'voz'] } }, data: { lastUsedAt: new Date() } });
    chamadas = [];
    await lerCotas();
    await lerCotas();
    expect(chamadas.filter((c) => new URL(c.url).pathname === '/v1/user/subscription')).toHaveLength(4);
  });

  it('Testar conta com chave recusada: a conta sai da rota pedindo credencial nova', async () => {
    const t = await testarConta('morta', dono);
    expect(t).toMatchObject({ ok: false, status: 401, mensagem: 'Invalid API key', pedeLogin: true });
  });

  it('Testar conta com chave restrita (sem voices_read): a chave vale, a lista vem vazia com o porquê em pt-BR', async () => {
    const t = await testarConta('restrita', dono);
    expect(t).toMatchObject({ ok: true, ref: 'el@restrita', vozes: [] });
    expect(t.ok && t.semVozes).toBe('a chave não tem a permissão voices_read: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição');
    const conta = await contaAgora('restrita');
    expect(conta).toMatchObject({ status: 'ok', circuito: 'closed' });
  });

  it('401 por permissão numa requisição: só o modelo espera, a conta segue servindo a fala e não pede login', async () => {
    const formulario = new FormData();
    formulario.append('model', 'el/scribe_v1@restrita');
    formulario.append('file', new File([AUDIO], 'fala.mp3', { type: 'audio/mpeg' }));
    const r = await transcricao(new Request('http://127.0.0.1/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${chave}` }, body: formulario }));
    expect(r.status).toBe(503); // 401 do provedor nunca volta como 401 (o cliente acharia que a chave do roteador morreu)
    const conta = await contaAgora('restrita');
    expect(conta).toMatchObject({ status: 'ok', circuito: 'closed' });
    expect(Object.keys(conta.esperasPorModelo)).toEqual(['scribe_v1']);
    expect(conta.esperasPorModelo.scribe_v1?.erro).toContain('a chave não tem a permissão speech_to_text');

    const voz = await fala(
      new Request('http://127.0.0.1/v1/audio/speech', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: 'el/eleven_v4@restrita', input: 'Olá', voice: 'voz-1' }),
      }),
    );
    expect(voz.status).toBe(200);
    expect(voz.headers.get('x-mr-served')).toBe('el@restrita eleven_v4');
  });
});

/** A conta como o roteador a enxerga agora (foto do banco + estado vivo). */
async function contaAgora(id: string) {
  return estadoVivo()
    .sobrepor((await obterFoto()).foto, Date.now())
    .contas.find((c) => c.id === id)!;
}

describe('ElevenLabs no buscador e no testador de modelos', () => {
  it('lista ao vivo: /v1/models com xi-api-key, só o que faz fala, somada ao catálogo', async () => {
    const r = await modelosDoProvedor('el');
    expect(r.aoVivo).toEqual({ tipo: 'ok', total: 2, conta: 'el@voz' });
    const lista = chamadas.find((c) => new URL(c.url).pathname === '/v1/models');
    expect(lista?.cabecalhos.get('xi-api-key')).toBe('xi-chave-boa');
    expect(lista?.cabecalhos.get('authorization')).toBeNull();
    const porId = new Map(r.modelos.map((m) => [m.id, m]));
    expect(porId.get('eleven_turbo_v2_5')).toMatchObject({ origem: 'ao-vivo', servico: 'fala', servido: false });
    expect(porId.get('eleven_multilingual_v2')).toMatchObject({ origem: 'ambos', servico: 'fala' });
    expect(porId.get('scribe_v1')).toMatchObject({ origem: 'catalogo', servico: 'transcricao', servido: true });
    expect(porId.has('eleven_multilingual_sts_v2')).toBe(false);
    // A busca geral também mostra o provedor só de mídia.
    expect((await modelosDeTodosOsProvedores()).map((g) => g.provedorId)).toEqual(['el']);
  });

  it('lista ao vivo com a chave recusada: diz o motivo do ElevenLabs e fica no catálogo', async () => {
    const r = await modelosDoProvedor('el', { contaId: 'morta' });
    expect(r.aoVivo).toEqual({ tipo: 'falhou', conta: 'el@morta', mensagem: '401: Invalid API key' });
    expect(r.modelos.some((m) => m.id === 'eleven_multilingual_v2')).toBe(true);
  });

  it('teste de fala: pega a primeira voz da conta (sem custo) e gera a frase curta com o modelo pedido', async () => {
    const t = await testarModelo('el', { modelo: 'eleven_multilingual_v2' }, dono);
    expect(t).toMatchObject({ ok: true, conta: 'el@voz', detalhe: 'gerou “Teste.” com a voz Rachel' });
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(['/v1/voices', '/v1/text-to-speech/voz-1']);
    expect(JSON.parse(String(chamadas[1]!.corpo))).toMatchObject({ text: 'Teste.', model_id: 'eleven_multilingual_v2' });
    expect((await db().auditLog.findFirstOrThrow()).action).toBe('modelo.testado');
  });

  it('teste de fala com a chave recusada: 401 com o motivo, sem gerar áudio', async () => {
    const t = await testarModelo('el', { modelo: 'eleven_v4', contaId: 'morta' }, dono);
    expect(t).toMatchObject({ ok: false, status: 401, mensagem: 'Invalid API key', conta: 'el@morta' });
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(['/v1/voices']);
  });

  it('teste de fala com chave restrita (sem voices_read): diz por que não escolhe a voz, sem gerar áudio', async () => {
    const t = await testarModelo('el', { modelo: 'eleven_v4', contaId: 'restrita' }, dono);
    expect(t).toMatchObject({ ok: false, status: 401, conta: 'el@restrita' });
    expect(t.ok === false && t.mensagem).toContain('o teste usa a primeira voz da conta, e a chave não tem a permissão voices_read');
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(['/v1/voices']);
  });

  it('lista ao vivo com chave restrita: diz a permissão que falta, em pt-BR', async () => {
    const r = await modelosDoProvedor('el', { contaId: 'restrita' });
    expect(r.aoVivo).toMatchObject({ tipo: 'falhou', conta: 'el@restrita' });
    expect(r.aoVivo.tipo === 'falhou' && r.aoVivo.mensagem).toContain('a chave não tem a permissão models_read');
  });

  it('transcrição não testa daqui (precisa de áudio): recusa sem chamar o ElevenLabs', async () => {
    await expect(testarModelo('el', { modelo: 'scribe_v1' }, dono)).rejects.toThrow(Recusa);
    expect(chamadas).toHaveLength(0);
  });
});

describe('vozes no painel', () => {
  it('lista as vozes da conta com tipo, idioma e prévia (só https), e guarda 5 min', async () => {
    const r = await listarVozes('el', { contaId: 'voz' });
    expect(r.conta).toMatchObject({ id: 'voz', ref: 'el@voz' });
    expect(r.vozes).toEqual([
      { id: 'voz-1', nome: 'Rachel', tipo: 'premade', idioma: 'pt', descricao: null, previa: 'https://storage.googleapis.com/eleven-public-prod/rachel.mp3', propria: false },
      { id: 'voz-2', nome: 'Adam', tipo: 'cloned', idioma: null, descricao: null, previa: null, propria: true },
      { id: 'voz-3', nome: 'Chuck', tipo: 'library', idioma: 'en', descricao: null, previa: null, propria: false },
      { id: 'voz-4', nome: 'Minha PVC', tipo: 'professional', idioma: null, descricao: null, previa: null, propria: true },
    ]);
    await listarVozes('el', { contaId: 'voz' });
    expect(chamadas).toHaveLength(1);
    await listarVozes('el', { contaId: 'voz', renovar: true });
    expect(chamadas).toHaveLength(2);
  });

  it('chave sem voices_read: a recusa diz a permissão que falta', async () => {
    await expect(listarVozes('el', { contaId: 'restrita' })).rejects.toThrow(/a chave não tem a permissão voices_read/);
  });

  it('voz pronta e voz da biblioteca não se apagam; a própria sai da conta, com auditoria, e a lista é perguntada de novo', async () => {
    await expect(apagarVoz('el', { contaId: 'voz', vozId: 'voz-1' }, dono)).rejects.toThrow(Recusa);
    await expect(apagarVoz('el', { contaId: 'voz', vozId: 'voz-3' }, dono)).rejects.toThrow(/veio da biblioteca do ElevenLabs/);
    chamadas = [];
    await expect(apagarVoz('el', { contaId: 'voz', vozId: 'voz-2' }, dono)).resolves.toEqual({ nome: 'Adam' });
    expect(chamadas.map((c) => `${c.metodo} ${new URL(c.url).pathname}`)).toEqual(['GET /v1/voices', 'DELETE /v1/voices/voz-2']);
    expect(await db().auditLog.findFirstOrThrow({ where: { action: 'conta.voz-excluida' } })).toMatchObject({ target: 'el@voz', detail: 'Adam (voz-2)' });
  });

  it('provedor que não é o ElevenLabs não tem vozes', async () => {
    await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude', kind: 'oauth', models: [] } });
    await expect(listarVozes('cc', {})).rejects.toThrow(/Vozes são do ElevenLabs/);
  });
});

describe('criar e clonar vozes no painel', () => {
  const caminhos = () => chamadas.map((c) => `${c.metodo} ${new URL(c.url).pathname}`);

  it('descrição curta nem sai do roteador', async () => {
    await expect(desenharVoz('el', { contaId: 'voz', descricao: 'curta', texto: null })).rejects.toThrow(/pelo menos 20 caracteres/);
    await expect(desenharVoz('el', { contaId: 'voz', descricao: 'uma voz grave e calma de narrador', texto: 'curto demais' })).rejects.toThrow(/pelo menos 100 caracteres/);
    expect(chamadas).toHaveLength(0);
  });

  it('gera as prévias (texto em branco = o ElevenLabs escreve), salva a escolhida com auditoria e esquece a lista', async () => {
    await listarVozes('el', { contaId: 'voz' });
    const d = await desenharVoz('el', { contaId: 'voz', descricao: '  uma voz grave e calma de narrador  ', texto: '   ' });
    expect(d).toEqual({
      conta: 'el@voz',
      texto: 'Texto que o ElevenLabs escreveu.',
      previas: [
        { idGerado: 'g-1', audioBase64: 'SUQz', tipo: 'audio/mpeg', duracaoS: 4.2 },
        { idGerado: 'g-2', audioBase64: 'SUQz', tipo: 'audio/mpeg', duracaoS: null },
      ],
    });
    expect(JSON.parse(String(chamadas.at(-1)!.corpo))).toEqual({ voice_description: 'uma voz grave e calma de narrador', auto_generate_text: true });
    expect(chamadas.at(-1)!.cabecalhos.get('xi-api-key')).toBe('xi-chave-boa');

    await expect(salvarVozDesenhada('el', { contaId: 'voz', idGerado: 'g-1', nome: 'Narrador', descricao: 'uma voz grave e calma de narrador' }, dono)).resolves.toEqual({ vozId: 'voz-nova', nome: 'Narrador' });
    expect(JSON.parse(String(chamadas.at(-1)!.corpo))).toEqual({ voice_name: 'Narrador', voice_description: 'uma voz grave e calma de narrador', generated_voice_id: 'g-1' });
    expect(await db().auditLog.findFirstOrThrow({ where: { action: 'conta.voz-criada' } })).toMatchObject({ target: 'el@voz', detail: 'Narrador (voz-nova)', actorId: 'dono' });
    await listarVozes('el', { contaId: 'voz' });
    expect(caminhos()).toEqual(['GET /v1/voices', 'POST /v1/text-to-voice/design', 'POST /v1/text-to-voice', 'GET /v1/voices']);
  });

  const audio = (nome: string, tipo = 'audio/mpeg') => new File([AUDIO], nome, { type: tipo });

  it('clonar sem a autorização do dono da voz, sem áudio ou com arquivo que não é áudio: recusa sem chamar o ElevenLabs', async () => {
    const base = { contaId: 'voz', nome: 'Minha voz', descricao: null, removerRuido: false };
    await expect(clonarVoz('el', { ...base, autorizado: false, arquivos: [audio('a.mp3')] }, dono)).rejects.toThrow(/autorização de quem é dono desta voz/);
    await expect(clonarVoz('el', { ...base, autorizado: true, arquivos: [] }, dono)).rejects.toThrow(/pelo menos um áudio/);
    await expect(clonarVoz('el', { ...base, autorizado: true, arquivos: [audio('a.mp3'), audio('planilha.xlsx', 'application/vnd.ms-excel')] }, dono)).rejects.toThrow(/Não parece áudio: planilha.xlsx/);
    expect(chamadas).toHaveLength(0);
    expect(await db().auditLog.count({ where: { action: 'conta.voz-clonada' } })).toBe(0);
  });

  it('clona: as amostras vão em multipart à conta escolhida, com auditoria das amostras e do consentimento', async () => {
    const r = await clonarVoz(
      'el',
      { contaId: 'voz', nome: 'Minha voz', descricao: 'voz da locução', removerRuido: true, autorizado: true, arquivos: [audio('um.mp3'), audio('dois.wav', '')] },
      dono,
    );
    expect(r).toEqual({ vozId: 'voz-clonada', nome: 'Minha voz', precisaVerificar: false });
    expect(caminhos()).toEqual(['POST /v1/voices/add']);
    const enviado = chamadas[0]!.corpo as FormData;
    expect(enviado.get('name')).toBe('Minha voz');
    expect(enviado.get('description')).toBe('voz da locução');
    expect(enviado.get('remove_background_noise')).toBe('true');
    expect(enviado.getAll('files').map((f) => (f as File).name)).toEqual(['um.mp3', 'dois.wav']);
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'conta.voz-clonada' } });
    expect(auditoria).toMatchObject({ target: 'el@voz', detail: 'Minha voz (voz-clonada), 2 amostras' });
    expect(auditoria.after).toMatchObject({ autorizado: true, removerRuido: true, amostras: [{ nome: 'um.mp3', bytes: 2048 }, { nome: 'dois.wav', bytes: 2048 }] });
  });
});
