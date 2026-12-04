// A leitura de cota, a lista de resets e o resgate têm de ir na MESMA conta que a conversa gasta (patch 009): sem o
// `ChatGPT-Account-ID`, uma conta com workspace lia um saldo e gastava o reset de outro. Também guarda o patch num sync.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExecutor } from 'open-sse/executors/index.js';
import { consumeCodexRateLimitResetCredit, getCodexRateLimitResetCredits, getUsageForProvider } from 'open-sse/services/usage.js';

const saida = vi.hoisted(() => ({ pedidos: [] as Array<{ url: string; cabecalhos: Record<string, string> }> }));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => ({
  ...(await original<object>()),
  proxyAwareFetch: async (url: string, opcoes?: { headers?: Record<string, string> }) => {
    saida.pedidos.push({ url, cabecalhos: opcoes?.headers ?? {} });
    return Response.json({ code: 'reset', windows_reset: 1, available_count: 0, credits: [], rate_limit: {} });
  },
}));

beforeEach(() => {
  saida.pedidos.length = 0;
});

const CASOS = [
  { caso: 'workspace escolhido', dados: { workspaceId: 'ws-1', chatgptAccountId: 'conta-1', accountId: 'outra' }, esperada: 'ws-1' },
  { caso: 'conta do login', dados: { chatgptAccountId: 'conta-1', accountId: 'outra' }, esperada: 'conta-1' },
  { caso: 'sem identificador', dados: {}, esperada: undefined },
];

describe('Codex: cota e reset na conta da conversa', () => {
  it.each(CASOS)('$caso', async ({ dados, esperada }) => {
    await getUsageForProvider({ provider: 'codex', accessToken: 't', providerSpecificData: dados });
    await getCodexRateLimitResetCredits('t', null, dados);
    await consumeCodexRateLimitResetCredit('t', 'pedido-1', null, dados);
    const conversa = await getExecutor('codex').buildHeaders({ accessToken: 't', providerSpecificData: dados }, true);
    expect(saida.pedidos.map((p) => new URL(p.url).pathname)).toEqual(['/backend-api/wham/usage', '/backend-api/wham/rate-limit-reset-credits', '/backend-api/wham/rate-limit-reset-credits/consume']);
    expect(saida.pedidos.map((p) => p.cabecalhos['ChatGPT-Account-ID'])).toEqual([esperada, esperada, esperada]);
    expect(conversa['ChatGPT-Account-ID']).toBe(esperada);
  });
});
