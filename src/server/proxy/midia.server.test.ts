// Serviços de mídia e formato Gemini de ponta a ponta: rota → chave → plano → motor do 9router → provedor de mentira →
// registro. Embeddings servidos de verdade (com o uso relatado), serviço que o provedor não faz recusado com o motivo,
// e o Gemini nas duas formas (com e sem stream) sem o envelope do Antigravity.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as transcricoes } from '@/app/api/v1/audio/transcriptions/route';
import { POST as embeddings } from '@/app/api/v1/embeddings/route';
import { POST as imagens } from '@/app/api/v1/images/generations/route';
import { POST as gemini } from '@/app/api/v1beta/models/[...caminho]/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { iniciarProvedorFalso, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

let provedor: ProvedorFalso;
let chave = '';

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', models: ['modelo-a'], config: { baseUrl: `${provedor.url}/v1` } } });
  const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-fa', { apiKey: 'chave-boa-a' });
  await db().account.create({ data: { id: 'conta-fa', providerId: 'fa', alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { fa: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  estadoVivo().esquecer('conta-fa');
  provedor.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

function pedir(rota: string, corpo: unknown, cabecalhos: Record<string, string> = { authorization: `Bearer ${chave}` }) {
  return new Request(`http://127.0.0.1:20140${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'teste/1.0', ...cabecalhos }, body: JSON.stringify(corpo) });
}

async function ultimoRegistro() {
  await descarregarRegistros();
  return db().requestLog.findFirstOrThrow({ orderBy: { at: 'desc' } });
}

describe('serviços de mídia pelo proxy', () => {
  it('embeddings: servidos pelo provedor, com o uso relatado no registro', async () => {
    const r = await embeddings(pedir('/v1/embeddings', { model: 'fa/vetor-teste', input: ['um', 'dois'] }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('fa@boa vetor-teste');
    const corpo = (await r.json()) as { data: unknown[] };
    expect(corpo.data).toHaveLength(2);
    expect(provedor.pedidos[0]).toMatchObject({ caminho: '/v1/embeddings', corpo: { model: 'vetor-teste', input: ['um', 'dois'] } });
    const registro = await ultimoRegistro();
    expect(registro).toMatchObject({ endpoint: '/v1/embeddings', status: 200, inputTokens: 5, outputTokens: 0, stream: false });
  });

  it('serviço que o provedor não faz: 400 com o motivo, sem chamar ninguém', async () => {
    const r = await imagens(pedir('/v1/images/generations', { model: 'fa/desenho', prompt: 'um gato' }));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: string } }).error.code).toBe('servico_sem_provedor');
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('transcrição sem multipart: 400 que diz como mandar', async () => {
    const r = await transcricoes(pedir('/v1/audio/transcriptions', { model: 'fa/x' }));
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { message: string } }).error.message).toContain('multipart/form-data');
  });
});

describe('formato Gemini (/v1beta)', () => {
  const corpoGemini = { contents: [{ role: 'user', parts: [{ text: 'Diga olá' }] }] };
  const rota = (caminho: string[]) => ({ params: Promise.resolve({ caminho }) });
  const comChave = () => ({ 'x-goog-api-key': chave });

  it('generateContent: o modelo vem do caminho e a resposta é um GenerateContentResponse sem envelope', async () => {
    const r = await gemini(pedir('/v1beta/models/fa/modelo-a:generateContent', corpoGemini, comChave()), rota(['fa', 'modelo-a:generateContent']));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('application/json');
    const corpo = (await r.json()) as { response?: unknown; candidates: Array<{ content: { parts: Array<{ text: string }> }; finishReason: string }> };
    expect(corpo.response).toBeUndefined();
    expect(corpo.candidates[0]?.content.parts).toEqual([{ text: 'Olá mundo' }]);
    expect(corpo.candidates[0]?.finishReason).toBe('STOP');
    const enviado = provedor.pedidos[0]?.corpo as { model: string; messages: Array<{ role: string; content: unknown }> };
    expect(enviado.model).toBe('modelo-a');
    expect(JSON.stringify(enviado.messages)).toContain('Diga olá');
    expect(await ultimoRegistro()).toMatchObject({ endpoint: '/v1beta/models:generateContent', status: 200, stream: false });
  });

  it('streamGenerateContent: um `data:` por pedaço, sem envelope e sem comentário de keep-alive (o SDK do Google travaria)', async () => {
    const r = await gemini(pedir('/v1beta/models/fa/modelo-a:streamGenerateContent?alt=sse', corpoGemini, comChave()), rota(['fa', 'modelo-a:streamGenerateContent']));
    expect(r.status).toBe(200);
    const texto = await r.text();
    const eventos = texto.split('\n\n').filter(Boolean);
    expect(eventos.every((e) => e.startsWith('data: '))).toBe(true);
    const pedacos = eventos.map((e) => JSON.parse(e.slice(6)) as { response?: unknown; candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> });
    expect(pedacos.some((p) => p.response)).toBe(false);
    expect(pedacos.flatMap((p) => p.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '') ?? []).join('')).toBe('Olá mundo');
  });

  it('erro no formato do Google; chave só no cabeçalho', async () => {
    const semChave = await gemini(pedir('/v1beta/models/fa/modelo-a:generateContent', corpoGemini, {}), rota(['fa', 'modelo-a:generateContent']));
    expect(semChave.status).toBe(401);
    expect(await semChave.json()).toMatchObject({ error: { code: 401, status: 'UNAUTHENTICATED', message: expect.stringContaining('x-goog-api-key') } });
    const metodo = await gemini(pedir('/v1beta/models/fa/modelo-a:embedContent', corpoGemini, comChave()), rota(['fa', 'modelo-a:embedContent']));
    expect(metodo.status).toBe(404);
  });

  it('JSON schema no pedido Gemini nunca some calado: o pivô do motor não o leva, então 400', async () => {
    const comSchema = { ...corpoGemini, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } } };
    const r = await gemini(pedir('/v1beta/models/fa/modelo-a:generateContent', comSchema, comChave()), rota(['fa', 'modelo-a:generateContent']));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { code: 400, status: 'INVALID_ARGUMENT' } });
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('countTokens: estimativa local, sem provedor', async () => {
    const r = await gemini(pedir('/v1beta/models/fa/modelo-a:countTokens', corpoGemini, comChave()), rota(['fa', 'modelo-a:countTokens']));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { totalTokens: number }).totalTokens).toBeGreaterThan(0);
    expect(provedor.pedidos).toHaveLength(0);
  });
});
