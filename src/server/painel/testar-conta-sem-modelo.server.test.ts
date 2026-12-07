// "Testar conta" num provedor que nasce sem modelo ligado (OpenRouter: o registro dele só lista mídia, então o catálogo não
// tem modelo de conversa e `Provider.models` fica vazio). Antes caía em "Sem modelo para testar"; agora o teste usa um da
// lista ao vivo da conta, o grátis primeiro, e uma chave que a lista recusa diz isso em vez de "sem modelo". O `fetch` para
// openrouter.ai é trocado por respostas de mentira: nenhuma chamada real.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { descarregarRegistros } from '@/server/proxy/registro';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerListasDeModelos } from './modelos-do-provedor';
import { testarConta } from './testar-conta';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

// A conversa do motor sai pelo `proxyAwareFetch` do vendor (capturado antes de qualquer stub do `fetch` global): é ele que vai
// para o OpenRouter de mentira. A lista de modelos usa o `fetch` global, trocado no `beforeEach`.
vi.mock('open-sse/utils/proxyFetch.js', async (original) => ({
  ...(await original<object>()),
  proxyAwareFetch: (url: string, opcoes?: RequestInit) => openRouterFalso(url, opcoes),
}));

const dono = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner' as const, doisFatores: true, ip: '127.0.0.1' };
const fetchDeVerdade = globalThis.fetch;
let chamadas: { metodo: string; caminho: string; corpo: unknown }[] = [];

/** O OpenRouter de mentira: a chave `or-chave-morta` responde 401; a boa lista dois modelos (um grátis) e responde a conversa. */
async function openRouterFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
  if (url.hostname !== 'openrouter.ai') return fetchDeVerdade(entrada, init);
  chamadas.push({ metodo: init?.method ?? 'GET', caminho: url.pathname, corpo: init?.body });
  const autorizacao = new Headers(init?.headers).get('authorization');
  if (autorizacao === 'Bearer or-chave-morta') return Response.json({ error: { code: 401, message: 'No auth credentials found' } }, { status: 401 });
  if (url.pathname === '/api/v1/models') return Response.json({ data: [{ id: 'acme/pago-1', context_length: 32_000 }, { id: 'acme/livre-1:free', context_length: 32_000 }] });
  if (url.pathname === '/api/v1/chat/completions')
    return Response.json({ id: 'gen-1', object: 'chat.completion', model: 'acme/livre-1:free', choices: [{ index: 0, message: { role: 'assistant', content: 'p' }, finish_reason: 'length' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
  return Response.json({ error: 'rota desconhecida' }, { status: 404 });
}

async function criarConta(id: string, apiKey: string) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId: 'openrouter', alias: id, label: id, priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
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
  // Como o painel o cria ao conectar a primeira conta: sem nenhum modelo (o catálogo só filtra o que é de mídia).
  await db().provider.create({ data: { id: 'openrouter', upstreamId: 'openrouter', name: 'OpenRouter', kind: 'apikey', strategy: 'priority', models: [] } });
  await criarConta('boa', 'or-chave-boa');
  await criarConta('morta', 'or-chave-morta');
  invalidarFoto();
  esquecerCredencial();
  for (const id of ['boa', 'morta']) estadoVivo().esquecer(id);
  esquecerListasDeModelos();
  chamadas = [];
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

describe('Testar conta sem modelo ligado (OpenRouter)', () => {
  it('usa um modelo da lista ao vivo da conta, o grátis primeiro', async () => {
    const t = await testarConta('boa', dono);
    expect(t).toMatchObject({ ok: true, ref: 'openrouter@boa', modelo: 'acme/livre-1:free' });
    const conversa = chamadas.find((c) => c.caminho === '/api/v1/chat/completions');
    expect(JSON.parse(String(conversa?.corpo))).toMatchObject({ model: 'acme/livre-1:free', max_tokens: 1 });
  });

  it('chave que a lista recusa: diz o motivo, em vez de "sem modelo para testar", e não chama a conversa', async () => {
    await expect(testarConta('morta', dono)).rejects.toMatchObject({ codigo: 'testeListaFalhou' });
    expect(chamadas.some((c) => c.caminho === '/api/v1/chat/completions')).toBe(false);
  });
});
