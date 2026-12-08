// Formato Gemini (`/v1beta`) numa conta Antigravity, de ponta a ponta: rota → chave → plano → motor → executor do
// Antigravity. Origem e destino têm o mesmo formato, então o motor NÃO traduz: o que o executor manda ao Google é o que
// o roteador montou. A saída para o Google é de mentira (o executor resolve o DNS por conta própria, então não basta um
// servidor local), e qualquer outro endereço de fora derruba o teste.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

type Parte = Record<string, unknown> & { text?: string };
type Declaracao = { name: string; parameters?: Esquema; parametersJsonSchema?: unknown };
type Esquema = { type?: string; properties?: Record<string, Esquema>; items?: Esquema; required?: string[] };
type EnviadoAoGoogle = {
  project: string;
  model: string;
  request: {
    contents: Array<{ role: string; parts: Parte[] }>;
    systemInstruction: { parts: Parte[] };
    generationConfig: Record<string, unknown>;
    tools?: Array<{ functionDeclarations: Declaracao[] }>;
  };
};

const google = vi.hoisted(() => ({ pedidos: [] as Array<{ url: string; corpo: unknown }> }));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => {
  const real = await original<{ proxyAwareFetch: (url: string, opcoes?: RequestInit, proxy?: unknown) => Promise<Response> }>();
  const pedaco = (parts: object[], extra: object = {}, uso?: object) =>
    `data: ${JSON.stringify({ response: { candidates: [{ content: { role: 'model', parts }, ...extra }], ...(uso ? { usageMetadata: uso } : {}), modelVersion: 'falso', responseId: 'r1' }, traceId: 't1' })}\n\n`;
  return {
    ...real,
    proxyAwareFetch: async (url: string, opcoes?: RequestInit, proxy?: unknown) => {
      const { hostname } = new URL(url);
      if (hostname === '127.0.0.1') return real.proxyAwareFetch(url, opcoes, proxy);
      if (!hostname.endsWith('cloudcode-pa.googleapis.com')) throw new Error(`o teste tentou sair da máquina: ${hostname}`);
      google.pedidos.push({ url, corpo: JSON.parse(String(opcoes?.body)) });
      const sse = pedaco([{ text: 'o' }]) + pedaco([{ text: 'k' }], { finishReason: 'STOP' }, { promptTokenCount: 21, candidatesTokenCount: 2, totalTokenCount: 23 });
      return new Response(sse, { headers: { 'content-type': 'text/event-stream' } });
    },
  };
});

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const MODELO = 'gemini-4-neon-high';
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
  await db().provider.create({ data: { id: 'ag', upstreamId: 'antigravity', name: 'Antigravity', kind: 'oauth', strategy: 'priority', models: [MODELO] } });
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', models: ['modelo-a'], config: { baseUrl: `${provedor.url}/v1` } } });
  const contas = [
    { id: 'conta-ag', providerId: 'ag', credencial: { accessToken: 'token-falso', refreshToken: 'renovacao-falsa', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), projectId: 'projeto-falso' } },
    { id: 'conta-fa', providerId: 'fa', credencial: { apiKey: 'chave-boa-a' } },
  ];
  for (const c of contas) {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(c.id, c.credencial);
    await db().account.create({ data: { id: c.id, providerId: c.providerId, alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
  }
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: {
      name: 'teste',
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      scope: { providers: { ag: { mode: 'all' }, fa: { mode: 'all' } } },
      models: { mode: 'all' },
      limits: {},
      security: {},
    },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  for (const c of contas) estadoVivo().esquecer(c.id);
  provedor.pedidos.length = 0;
  google.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

function chamar(modelo: string, metodo: 'generateContent' | 'streamGenerateContent', corpo: unknown) {
  const caminho = `${modelo}:${metodo}`.split('/');
  return gemini(
    new Request(`http://127.0.0.1:20140/v1beta/models/${caminho.join('/')}`, {
      method: 'POST',
      // O User-Agent do Gemini CLI 0.71.1.
      headers: { 'content-type': 'application/json', 'user-agent': `GeminiCLI/0.71.1/${MODELO} (linux; x64; terminal)`, 'x-goog-api-key': chave },
      body: JSON.stringify(corpo),
    }),
    { params: Promise.resolve({ caminho }) },
  );
}

function enviadoAoGoogle(): EnviadoAoGoogle {
  expect(google.pedidos).toHaveLength(1);
  return google.pedidos[0]!.corpo as EnviadoAoGoogle;
}

/** O que o Gemini CLI manda: ferramentas em `parametersJsonSchema`, amostragem com `topK` e histórico com chamada. */
const pedidoDoCli = {
  systemInstruction: { role: 'user', parts: [{ text: 'Você é um agente de terminal.' }] },
  contents: [
    { role: 'user', parts: [{ text: 'Liste a pasta' }] },
    { role: 'model', parts: [{ functionCall: { name: 'list_directory', args: { dir_path: '.' } } }] },
    { role: 'user', parts: [{ functionResponse: { name: 'list_directory', response: { output: 'vazia' } } }] },
  ],
  generationConfig: { temperature: 1, topP: 0.95, topK: 64, maxOutputTokens: 4000, thinkingConfig: { includeThoughts: true } },
  tools: [
    {
      functionDeclarations: [
        { name: 'list_directory', description: 'Lista uma pasta', parametersJsonSchema: { type: 'object', properties: { dir_path: { type: 'string' } }, required: ['dir_path'] } },
      ],
    },
    {
      functionDeclarations: [
        // Como o SDK do Google declara (`Type.OBJECT`): tipos em maiúsculas. Há um campo CHAMADO `type`.
        { name: 'registrar', parameters: { type: 'OBJECT', properties: { type: { type: 'STRING' }, itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' } } } } }, required: ['type'] } },
      ],
    },
  ],
};

describe('formato Gemini numa conta Antigravity', () => {
  it('o pedido vai no envelope do Antigravity, sem nada do corpo Gemini solto no topo', async () => {
    const r = await chamar(`ag/${MODELO}`, 'generateContent', { contents: [{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 100 } });
    expect(r.status).toBe(200);
    const resposta = (await r.json()) as { response?: unknown; candidates: Array<{ content: { parts: Parte[] } }> };
    expect(resposta.response).toBeUndefined();
    expect(resposta.candidates[0]?.content.parts).toEqual([{ text: 'ok' }]);

    const enviado = enviadoAoGoogle();
    expect(Object.keys(enviado).sort()).toEqual(['model', 'project', 'request', 'requestId', 'userAgent']);
    expect(enviado.project).toBe('projeto-falso');
    expect(enviado.model).toBe(MODELO);
    expect(enviado.request.contents).toEqual([{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }]);

    await descarregarRegistros();
    expect(await db().requestLog.findFirstOrThrow()).toMatchObject({ status: 200, inputTokens: 21, outputTokens: 2 });
  });

  it('em stream, um `data:` por pedaço e sem o envelope', async () => {
    const r = await chamar(`ag/${MODELO}`, 'streamGenerateContent', { contents: [{ role: 'user', parts: [{ text: 'Diga ok' }] }] });
    expect(r.status).toBe(200);
    const eventos = (await r.text()).split('\n\n').filter(Boolean);
    const pedacos = eventos.map((e) => JSON.parse(e.replace(/^data: /, '')) as { response?: unknown; candidates?: Array<{ content?: { parts?: Parte[] } }> });
    expect(eventos.every((e) => e.startsWith('data: '))).toBe(true);
    expect(pedacos.some((p) => p.response)).toBe(false);
    expect(pedacos.flatMap((p) => p.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '') ?? []).join('')).toBe('ok');
  });

  it('`role` ausente (a API do Google aceita) não faz a mensagem sumir', async () => {
    const r = await chamar(`ag/${MODELO}`, 'generateContent', { contents: [{ parts: [{ text: 'sem papel' }] }] });
    expect(r.status).toBe(200);
    expect(enviadoAoGoogle().request.contents).toEqual([{ role: 'user', parts: [{ text: 'sem papel' }] }]);
  });

  it('pedido do Gemini CLI: as ferramentas chegam com os parâmetros e a amostragem que o Gemini 4 recusa fica fora', async () => {
    const r = await chamar(`ag/${MODELO}`, 'generateContent', pedidoDoCli);
    expect(r.status).toBe(200);
    const { request } = enviadoAoGoogle();

    const declaracoes = request.tools?.[0]?.functionDeclarations ?? [];
    expect(declaracoes.map((d) => d.name)).toEqual(['list_directory', 'registrar']);
    expect(declaracoes.every((d) => d.parametersJsonSchema === undefined)).toBe(true);
    expect(declaracoes[0]?.parameters).toEqual({ type: 'object', properties: { dir_path: { type: 'string' } }, required: ['dir_path'] });
    expect(declaracoes[1]?.parameters).toEqual({
      type: 'object',
      properties: { type: { type: 'string' }, itens: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' } } } } },
      required: ['type'],
    });

    expect(Object.keys(request.generationConfig)).not.toEqual(expect.arrayContaining(['temperature']));
    expect(request.generationConfig).not.toHaveProperty('topP');
    expect(request.generationConfig).not.toHaveProperty('topK');
    expect(request.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(4000);
    expect(request.systemInstruction.parts.map((p) => p.text)).toContain('Você é um agente de terminal.');
    expect(request.contents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
    expect(request.contents[2]?.parts[0]).toHaveProperty('functionResponse');
  });

  it('o mesmo pedido num provedor de OUTRO formato também leva os parâmetros das ferramentas', async () => {
    const r = await chamar('fa/modelo-a', 'generateContent', pedidoDoCli);
    expect(r.status).toBe(200);
    const enviado = provedor.pedidos[0]?.corpo as { tools: Array<{ function: { name: string; parameters: Esquema } }>; temperature?: number };
    expect(Object.keys(enviado.tools[0]?.function.parameters.properties ?? {})).toEqual(['dir_path']);
    expect(Object.keys(enviado.tools[1]?.function.parameters.properties ?? {})).toEqual(['type', 'itens']);
    // Fora do Antigravity a amostragem segue como o cliente pediu.
    expect(enviado.temperature).toBe(1);
    expect(google.pedidos).toHaveLength(0);
  });
});
