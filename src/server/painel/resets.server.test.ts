// "Usar reset" de ponta a ponta no banco de teste, com o Codex de mentira. Reset gasto não volta: o que se prova aqui é
// que dois cliques viram um pedido só, que o pedido sem resposta se repete com o MESMO id, e que a conta só sai da espera
// quando o Codex aceitou.
import { randomBytes } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { atualizarCotaDaConta } from '@/server/cotas';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import type { Ator } from './acao';
import { detalheDoProvedor } from './provedores';
import { usarResetDoCodex, VALIDADE_DA_TRAVA_MS } from './resets';

type Resposta = { status?: number; corpo: unknown };

const codex = vi.hoisted(() => ({
  resgates: [] as string[],
  resgate: (async () => ({ corpo: {} })) as () => Promise<{ status?: number; corpo: unknown }>,
  usoPct: 95,
  resets: 2,
}));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => ({
  ...(await original<object>()),
  proxyAwareFetch: async (url: string, opcoes?: { body?: string }) => {
    const { hostname, pathname } = new URL(url);
    if (hostname !== 'chatgpt.com') throw new Error(`o teste tentou sair da máquina: ${hostname}`);
    if (pathname.endsWith('/consume')) {
      codex.resgates.push((JSON.parse(String(opcoes?.body)) as { redeem_request_id: string }).redeem_request_id);
      const r = await codex.resgate();
      return Response.json(r.corpo, { status: r.status ?? 200 });
    }
    if (pathname.endsWith('/rate-limit-reset-credits')) {
      return Response.json({ available_count: codex.resets, credits: Array.from({ length: codex.resets }, (_, i) => ({ status: 'available', expires_at: `2099-0${i + 1}-10T00:00:00Z` })) });
    }
    const janela = { used_percent: codex.usoPct, reset_at: 4_000_000_000 };
    return Response.json({ plan_type: 'plus', rate_limit: { primary_window: janela, secondary_window: janela }, rate_limit_reset_credits: { available_count: codex.resets } });
  },
}));

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const DONO: Ator = { id: 'u1', nome: 'Dono', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '10.0.0.1' };
const ID = 'conta-cx';
const aceita = (): Promise<Resposta> => {
  codex.usoPct = 0;
  codex.resets -= 1;
  return Promise.resolve({ corpo: { code: 'reset', windows_reset: 2 } });
};
const responde = (resposta: Resposta) => () => Promise.resolve(resposta);

async function criar(provedor: string, upstreamId: string, id: string) {
  await db().provider.create({ data: { id: provedor, upstreamId, name: upstreamId, kind: 'oauth', strategy: 'priority', models: ['m'] } });
  const credencial = { accessToken: 'token-falso', refreshToken: 'renovacao-falsa', expiresAt: new Date(Date.now() + 86_400_000).toISOString(), lastRefreshAt: new Date().toISOString() };
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, credencial);
  await db().account.create({ data: { id, providerId: provedor, alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
}

const conta = () => db().account.findUniqueOrThrow({ where: { id: ID }, include: { quotas: true } });
const porEmEspera = (status: 'cooldown' | 'paused' = 'cooldown') =>
  db().account.update({ where: { id: ID }, data: { status, cooldownUntil: new Date(Date.now() + 3_600_000), modelCooldowns: { m: { ate: Date.now() + 3_600_000, erro: '429' } }, circuit: 'open', lastError: '429' } });

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
});

beforeEach(async () => {
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "AuditLog", "QuotaWindow", "Account", "Provider", "Model", "Settings" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: {} } });
  await criar('cx', 'codex', ID);
  invalidarFoto();
  esquecerCredencial();
  estadoVivo().esquecer(ID);
  Object.assign(codex, { resgates: [], resgate: aceita, usoPct: 95, resets: 2 });
});

describe('resets na tela do provedor', () => {
  it('a leitura de cota guarda os resets e o cartão da conta os mostra', async () => {
    await atualizarCotaDaConta(ID, 'codex', 'pt-BR');
    expect((await conta()).limitResets).toMatchObject({ disponiveis: 2 });
    const detalhe = await detalheDoProvedor('cx');
    expect(detalhe?.contas[0]?.resets).toEqual({ disponiveis: 2, validoAte: Date.parse('2099-01-10T00:00:00Z'), limpa: [], semResposta: false, poucoARecuperar: false });
  });

  it('avisa quando há pouco a recuperar e desconta o que venceu depois da leitura', async () => {
    codex.usoPct = 20;
    await atualizarCotaDaConta(ID, 'codex', 'pt-BR');
    expect((await detalheDoProvedor('cx'))?.contas[0]?.resets).toMatchObject({ disponiveis: 2, poucoARecuperar: true });
    // Depois da primeira validade, sobra um só.
    expect((await detalheDoProvedor('cx', Date.parse('2099-01-11T00:00:00Z')))?.contas[0]?.resets).toMatchObject({ disponiveis: 1, validoAte: Date.parse('2099-02-10T00:00:00Z') });
  });
});

describe('usar um reset', () => {
  it('aceito: sai da espera, relê a cota e fica na auditoria com a cota de antes', async () => {
    await atualizarCotaDaConta(ID, 'codex', 'pt-BR');
    await porEmEspera();
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'resetado', janelas: 2, ref: 'cx@boa', pausada: false, cotaRelida: true });
    const depois = await conta();
    expect(depois).toMatchObject({ status: 'ok', circuit: 'closed', cooldownUntil: null, modelCooldowns: {}, lastError: null, resetRequestId: null, resetRequestAt: null });
    expect(depois.quotas.map((q) => q.usedPct)).toEqual([0, 0]);
    expect(depois.limitResets).toMatchObject({ disponiveis: 1 });
    expect(codex.resgates).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/)]);
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'conta.reset' } });
    expect(auditoria).toMatchObject({ actorName: 'Dono', target: 'cx@boa', detail: 'limite resetado', after: { resultado: 'resetado', janelas: 2, status: 200 } });
    expect(auditoria.before).toMatchObject({ resets: 2, cotas: [{ usadoPct: 95 }, { usadoPct: 95 }] });
  });

  it('conta pausada continua pausada, sem as esperas', async () => {
    await porEmEspera('paused');
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'resetado', pausada: true });
    expect(await conta()).toMatchObject({ status: 'paused', circuit: 'closed', cooldownUntil: null, modelCooldowns: {} });
  });

  it('recusa de nada a resetar não tira a conta da espera nem guarda o pedido', async () => {
    await porEmEspera();
    codex.resgate = responde({ corpo: { code: 'nothing_to_reset', windows_reset: 0 } });
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'nada-a-resetar' });
    expect(await conta()).toMatchObject({ status: 'cooldown', circuit: 'open', resetRequestId: null, resetRequestAt: null });
  });

  it('sem resposta: o id fica e a repetição manda o MESMO pedido', async () => {
    codex.resgate = responde({ status: 500, corpo: {} });
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'incerto', status: 500 });
    const pendente = (await conta()).resetRequestId;
    expect(pendente).toBe(codex.resgates[0]);
    expect((await detalheDoProvedor('cx'))?.contas[0]?.resets).toMatchObject({ semResposta: true });

    // Login vencido na repetição: não diz o que houve com o primeiro envio, e o id continua.
    codex.resgate = responde({ status: 401, corpo: {} });
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'recusado' });
    expect((await conta()).resetRequestId).toBe(pendente);

    codex.resgate = responde({ corpo: { code: 'already_redeemed', windows_reset: 2 } });
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'ja-aceito' });
    expect(codex.resgates).toEqual([pendente, pendente, pendente]);
    expect((await conta()).resetRequestId).toBeNull();
  });

  it('recusa de um pedido novo não deixa pedido pendente, e o próximo leva outro id', async () => {
    codex.resgate = responde({ status: 401, corpo: {} });
    await usarResetDoCodex(ID, DONO);
    expect((await conta()).resetRequestId).toBeNull();
    await usarResetDoCodex(ID, DONO);
    expect(new Set(codex.resgates).size).toBe(2);
  });

  it('dois cliques ao mesmo tempo viram um pedido só', async () => {
    let soltar: () => void = () => {};
    let chegou: () => void = () => {};
    const noProvedor = new Promise<void>((r) => (chegou = r));
    codex.resgate = () => {
      chegou();
      return new Promise<Resposta>((r) => (soltar = () => r({ corpo: { code: 'reset', windows_reset: 1 } })));
    };
    const primeiro = usarResetDoCodex(ID, DONO);
    await noProvedor;
    await expect(usarResetDoCodex(ID, DONO)).rejects.toMatchObject({ codigo: 'resetEmAndamento' });
    soltar();
    await expect(primeiro).resolves.toMatchObject({ resultado: 'resetado' });
    expect(codex.resgates).toHaveLength(1);
  });

  it('trava largada por um processo que morreu vence, e o pedido dele se repete', async () => {
    await db().account.update({ where: { id: ID }, data: { resetRequestAt: new Date(Date.now() - VALIDADE_DA_TRAVA_MS - 1000), resetRequestId: 'pedido-de-antes' } });
    await expect(usarResetDoCodex(ID, DONO)).resolves.toMatchObject({ resultado: 'resetado' });
    expect(codex.resgates).toEqual(['pedido-de-antes']);
  });

  it('conta de outro provedor não chega a chamar ninguém', async () => {
    await criar('cc', 'claude', 'conta-cc');
    await expect(usarResetDoCodex('conta-cc', DONO)).rejects.toMatchObject({ codigo: 'resetSoNoCodex' });
    await expect(usarResetDoCodex('nao-existe', DONO)).rejects.toMatchObject({ codigo: 'contaNaoExiste' });
    expect(codex.resgates).toHaveLength(0);
  });
});
