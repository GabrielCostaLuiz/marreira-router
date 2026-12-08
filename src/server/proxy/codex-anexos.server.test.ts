// PDF numa conta Codex, de ponta a ponta: rota → chave → plano → motor (filtro e tradução) → executor do Codex. É o que
// sai para o backend que prova que o arquivo chega: sem os patches 007 e 008 o motor trocava o PDF por um aviso e a
// resposta saía 200. A saída para o Codex é de mentira, e qualquer outro endereço de fora derruba o teste.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as chatCompletions } from '@/app/api/v1/chat/completions/route';
import { POST as messages } from '@/app/api/v1/messages/route';
import { POST as responses } from '@/app/api/v1/responses/route';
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

const codex = vi.hoisted(() => ({ pedidos: [] as Array<{ url: string; corpo: unknown }> }));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => {
  const real = await original<object>();
  const evento = (type: string, dados: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...dados })}\n\n`;
  return {
    ...real,
    proxyAwareFetch: async (url: string, opcoes?: RequestInit) => {
      const { hostname } = new URL(url);
      if (hostname !== 'chatgpt.com') throw new Error(`o teste tentou sair da máquina: ${hostname}`);
      codex.pedidos.push({ url, corpo: JSON.parse(String(opcoes?.body)) });
      const mensagem = { type: 'message', id: 'm1', role: 'assistant', content: [{ type: 'output_text', text: 'ok' }] };
      const sse =
        evento('response.created', { response: { id: 'r1', status: 'in_progress', output: [] } }) +
        evento('response.output_item.added', { output_index: 0, item: { ...mensagem, content: [] } }) +
        evento('response.output_text.delta', { output_index: 0, item_id: 'm1', delta: 'ok' }) +
        evento('response.output_item.done', { output_index: 0, item: mensagem }) +
        evento('response.completed', { response: { id: 'r1', status: 'completed', output: [mensagem], usage: { input_tokens: 21, output_tokens: 2, total_tokens: 23 } } });
      return new Response(sse, { headers: { 'content-type': 'text/event-stream' } });
    },
  };
});

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const MODELO = 'gpt-5.6-terra';
const BASE64 = 'JVBERi0xLjQK';
const PDF = `data:application/pdf;base64,${BASE64}`;
let chave = '';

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
  await db().provider.create({ data: { id: 'cx', upstreamId: 'codex', name: 'Codex', kind: 'oauth', strategy: 'priority', models: [MODELO, 'gpt-reserve'] } });
  const credencial = { accessToken: 'token-falso', refreshToken: 'renovacao-falsa', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), lastRefreshAt: new Date().toISOString() };
  const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-cx', credencial);
  await db().account.create({ data: { id: 'conta-cx', providerId: 'cx', alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { cx: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  estadoVivo().esquecer('conta-cx');
  codex.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

const pedir = (caminho: string, corpo: unknown) =>
  new Request(`http://127.0.0.1:20140${caminho}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'curl/8.9', authorization: `Bearer ${chave}` }, body: JSON.stringify(corpo) });

/** As partes de conteúdo que chegaram ao backend do Codex. */
function partesEnviadas(): Array<Record<string, unknown>> {
  expect(codex.pedidos).toHaveLength(1);
  const { input } = codex.pedidos[0]!.corpo as { input: Array<{ content?: Array<Record<string, unknown>> }> };
  return input.flatMap((item) => item.content ?? []);
}

const FORMATOS = [
  {
    nome: 'Chat Completions (parte file)',
    chamar: (modelo: string) => chatCompletions(pedir('/v1/chat/completions', { model: modelo, messages: [{ role: 'user', content: [{ type: 'file', file: { filename: 'nota.pdf', file_data: PDF } }, { type: 'text', text: 'resuma' }] }] })),
    arquivo: 'nota.pdf',
  },
  {
    nome: 'Responses (input_file)',
    chamar: (modelo: string) => responses(pedir('/v1/responses', { model: modelo, input: [{ type: 'message', role: 'user', content: [{ type: 'input_file', filename: 'nota.pdf', file_data: PDF }, { type: 'input_text', text: 'resuma' }] }] })),
    arquivo: 'nota.pdf',
  },
  {
    nome: 'Anthropic (document)',
    chamar: (modelo: string) => messages(pedir('/v1/messages', { model: modelo, max_tokens: 100, messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: BASE64 } }, { type: 'text', text: 'resuma' }] }] })),
    arquivo: 'document.pdf',
  },
];

describe('PDF numa conta Codex', () => {
  it.each(FORMATOS)('$nome chega como input_file, uma vez só e nunca como texto', async ({ chamar, arquivo }) => {
    const r = await chamar(`cx/${MODELO}`);
    expect(r.status, await r.text()).toBe(200);
    const partes = partesEnviadas();
    expect(partes).toContainEqual({ type: 'input_file', filename: arquivo, file_data: PDF });
    const enviado = JSON.stringify(codex.pedidos[0]!.corpo);
    expect(enviado.split(BASE64)).toHaveLength(2);
    expect(enviado).not.toContain('file omitted');
  });

  it('o inverso: modelo do Codex sem leitura de arquivo recusa o pedido, e nada sai', async () => {
    const r = await FORMATOS[0]!.chamar('cx/gpt-reserve');
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { code: 'anexo_sem_suporte' } });
    expect(codex.pedidos).toHaveLength(0);
  });
});
