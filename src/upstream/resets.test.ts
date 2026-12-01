// A leitura dos resets (Codex e Claude) e o desfecho do resgate do Codex, com o provedor de mentira. O resgate gasta algo
// que não volta: cada resposta oficial (`reset`, `already_redeemed`, `nothing_to_reset`, `no_credit`) e cada falha tem
// de cair no desfecho certo, porque é ele que decide se o id do pedido se repete.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseClaudeResetGrants } from 'open-sse/services/usage/claude.js';
import { resetsDaLeitura, resgatarResetDoCodex } from './resets';

const saida = vi.hoisted(() => ({
  pedidos: [] as Array<{ url: string; corpo: string | undefined }>,
  responder: (() => Response.json({})) as (url: string) => Response | Promise<Response>,
}));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => ({
  ...(await original<object>()),
  proxyAwareFetch: async (url: string, opcoes?: { body?: string }) => {
    saida.pedidos.push({ url, corpo: opcoes?.body });
    return saida.responder(url);
  },
}));

const AGORA = Date.parse('2026-12-01T12:00:00Z');
const CREDENCIAIS = { accessToken: 'token-falso', providerSpecificData: { chatgptAccountId: 'conta-1' } };

beforeEach(() => {
  saida.pedidos.length = 0;
});

describe('resets na leitura de cota', () => {
  it('Codex: quantidade da leitura e validade de cada um que está disponível', async () => {
    saida.responder = () =>
      Response.json({
        available_count: 2,
        credits: [
          { status: 'available', expires_at: '2026-12-20T00:00:00Z' },
          { status: 'redeemed', expires_at: '2026-12-02T00:00:00Z' },
          { status: 'available', expires_at: null },
        ],
      });
    await expect(resetsDaLeitura('codex', { availableCount: 2 }, CREDENCIAIS, AGORA)).resolves.toEqual({
      disponiveis: 2,
      itens: [
        { quantos: 1, validoAte: '2026-12-20T00:00:00.000Z', limpa: [] },
        { quantos: 1, validoAte: null, limpa: [] },
      ],
    });
  });

  it('Codex sem reset não faz a segunda chamada; com a lista fora do ar, fica a quantidade', async () => {
    await expect(resetsDaLeitura('codex', { availableCount: 0 }, CREDENCIAIS, AGORA)).resolves.toEqual({ disponiveis: 0, itens: [] });
    expect(saida.pedidos).toHaveLength(0);
    saida.responder = () => new Response('fora do ar', { status: 503 });
    await expect(resetsDaLeitura('codex', { availableCount: 3 }, CREDENCIAIS, AGORA)).resolves.toEqual({ disponiveis: 3, itens: [] });
  });

  it('Claude: soma só o que dá para usar, a partir do bloco como o motor o entrega', async () => {
    const informado = parseClaudeResetGrants({
      eligible: true,
      grants: [
        { id: 'a', resets_left: 2, ends_at: '2027-03-09T07:59:00Z', clears: ['five_hour', 'seven_day'] },
        { id: 'pausado', resets_left: 1, paused: true },
        { id: 'vencido', resets_left: 1, ends_at: '2026-11-01T00:00:00Z' },
        { id: 'usado', resets_left: 0 },
      ],
    });
    await expect(resetsDaLeitura('claude', informado, CREDENCIAIS, AGORA)).resolves.toEqual({
      disponiveis: 2,
      itens: [{ quantos: 2, validoAte: '2027-03-09T07:59:00Z', limpa: ['five_hour', 'seven_day'] }],
    });
    expect(saida.pedidos).toHaveLength(0);
  });

  it('leitura que não fala de reset não apaga; conta sem o recurso vem nula; outro provedor fica de fora', async () => {
    await expect(resetsDaLeitura('claude', undefined, CREDENCIAIS, AGORA)).resolves.toBeUndefined();
    await expect(resetsDaLeitura('claude', parseClaudeResetGrants(undefined), CREDENCIAIS, AGORA)).resolves.toBeNull();
    await expect(resetsDaLeitura('glm', { availableCount: 4 }, CREDENCIAIS, AGORA)).resolves.toBeUndefined();
  });
});

describe('resgate de um reset do Codex', () => {
  it.each([
    { caso: 'aceito', status: 200, corpo: { code: 'reset', windows_reset: 2 }, resultado: 'resetado' },
    { caso: 'já aceito antes', status: 200, corpo: { code: 'already_redeemed', windows_reset: 2 }, resultado: 'ja-aceito' },
    { caso: 'nada a resetar', status: 200, corpo: { code: 'nothing_to_reset', windows_reset: 0 }, resultado: 'nada-a-resetar' },
    { caso: 'sem reset', status: 200, corpo: { code: 'no_credit', windows_reset: 0 }, resultado: 'sem-reset' },
    { caso: 'login recusado', status: 401, corpo: { detail: 'unauthorized' }, resultado: 'recusado' },
    { caso: 'conflito', status: 409, corpo: {}, resultado: 'incerto' },
    { caso: 'erro do servidor', status: 500, corpo: {}, resultado: 'incerto' },
    { caso: 'resposta desconhecida', status: 200, corpo: { code: 'outra_coisa' }, resultado: 'incerto' },
  ])('$caso → $resultado', async ({ status, corpo, resultado }) => {
    saida.responder = () => Response.json(corpo, { status });
    await expect(resgatarResetDoCodex(CREDENCIAIS, 'pedido-7')).resolves.toMatchObject({ resultado, status });
    expect(saida.pedidos).toEqual([{ url: 'https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume', corpo: JSON.stringify({ redeem_request_id: 'pedido-7' }) }]);
  });

  it('rede que cai e provedor que não responde no prazo são incertos', async () => {
    saida.responder = () => Promise.reject(new Error('ECONNRESET'));
    await expect(resgatarResetDoCodex(CREDENCIAIS, 'p')).resolves.toMatchObject({ resultado: 'incerto', status: null });
    saida.responder = () => new Promise<Response>(() => {});
    await expect(resgatarResetDoCodex(CREDENCIAIS, 'p', 20)).resolves.toMatchObject({ resultado: 'incerto', status: null, detalhe: 'timeout 20 ms' });
  });
});
