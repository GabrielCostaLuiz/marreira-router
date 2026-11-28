// Renovação em segundo plano contra o Postgres de teste. Só o executor do provedor (que chamaria o endpoint de token de
// verdade) é trocado por um dublê; leitura, trava, cofre e gravação são o caminho real.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const executor = vi.hoisted(() => ({
  noAuth: false,
  needsRefresh: vi.fn((c: { expiresAt?: string }) => !!c.expiresAt && Date.parse(c.expiresAt) - Date.now() < 300_000),
  refreshCredentials: vi.fn(),
}));
vi.mock('@/upstream', async (original) => ({ ...(await original<typeof import('@/upstream')>()), getExecutor: () => executor }));

const { renovarTokens, esquecerEsperas } = await import('./renovacao');
const { esquecerCredencial, garantirTokenValido, lerCredenciais, renovarComTravaNoBanco } = await import('@/server/proxy/credenciais');

const MIN = 60_000;
const DIA = 86_400_000;

async function conta(id: string, opcoes: { venceEmMs: number; usadaHaMs?: number | null; status?: 'ok' | 'paused' }) {
  const expiresAt = new Date(Date.now() + opcoes.venceEmMs).toISOString();
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { accessToken: `at-${id}`, refreshToken: `rt-${id}`, expiresAt });
  const usadaHaMs = opcoes.usadaHaMs === undefined ? MIN : opcoes.usadaHaMs;
  await db().account.create({
    data: {
      id,
      providerId: 'cc',
      alias: id,
      label: id,
      status: opcoes.status ?? 'ok',
      credentials: Uint8Array.from(dados),
      dataKeyId,
      tokenExpiresAt: new Date(expiresAt),
      lastUsedAt: usadaHaMs === null ? null : new Date(Date.now() - usadaHaMs),
    },
  });
}

// A chave de dados do cofre fica na memória do processo: some só uma vez, antes de tudo.
beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "Provider", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "Provider" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth' } });
  esquecerCredencial();
  esquecerEsperas();
  vi.clearAllMocks();
  executor.refreshCredentials.mockResolvedValue({ accessToken: 'at-novo', refreshToken: 'rt-novo', expiresIn: 28_800 });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('renovação de tokens em segundo plano', () => {
  it('renova a conta em uso perto de vencer e grava o token novo com a validade', async () => {
    await conta('perto', { venceEmMs: 2 * MIN });
    await conta('folgada', { venceEmMs: 6 * 60 * MIN });
    await expect(renovarTokens()).resolves.toEqual({ conferidas: 2, renovadas: 1, falharam: 0, adiadas: 0 });
    expect(executor.refreshCredentials).toHaveBeenCalledTimes(1);
    const c = await lerCredenciais('perto');
    expect(c).toMatchObject({ accessToken: 'at-novo', refreshToken: 'rt-novo' });
    const linha = await db().account.findUniqueOrThrow({ where: { id: 'perto' } });
    expect(linha.tokenExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 7 * 60 * MIN);
  });

  it('não toca em conta que este roteador não usou (importada e parada), nem em conta pausada', async () => {
    await conta('importada', { venceEmMs: -MIN, usadaHaMs: null });
    await conta('parada', { venceEmMs: -MIN, usadaHaMs: 8 * DIA });
    await conta('pausada', { venceEmMs: -MIN, status: 'paused' });
    await expect(renovarTokens()).resolves.toMatchObject({ conferidas: 0, renovadas: 0 });
    expect(executor.refreshCredentials).not.toHaveBeenCalled();
  });

  it('renovação recusada adia a conta (sem bater no provedor a cada rodada) e volta a tentar depois da espera', async () => {
    await conta('recusada', { venceEmMs: MIN });
    executor.refreshCredentials.mockResolvedValue(null);
    const agora = Date.now();
    await expect(renovarTokens(agora)).resolves.toMatchObject({ falharam: 1 });
    await expect(renovarTokens(agora + 5 * MIN)).resolves.toMatchObject({ conferidas: 0, adiadas: 1 });
    expect(executor.refreshCredentials).toHaveBeenCalledTimes(1);
    executor.refreshCredentials.mockResolvedValue({ accessToken: 'at-novo', expiresIn: 28_800 });
    await expect(renovarTokens(agora + 16 * MIN)).resolves.toMatchObject({ renovadas: 1, adiadas: 0 });
    // a credencial atual continua de pé durante a falha: o refresh token antigo não se perde
    expect(await lerCredenciais('recusada')).toMatchObject({ accessToken: 'at-novo', refreshToken: 'rt-recusada' });
  });

  it('divide a trava com o proxy: requisição e tarefa ao mesmo tempo renovam uma vez só', async () => {
    await conta('disputada', { venceEmMs: MIN });
    let soltar: (v: unknown) => void = () => {};
    executor.refreshCredentials.mockReturnValue(new Promise((ok) => (soltar = ok)));
    const pelaTarefa = renovarTokens();
    // a tarefa já está no provedor (com a trava) quando a requisição chega
    await vi.waitFor(() => expect(executor.refreshCredentials).toHaveBeenCalled());
    const pelaRequisicao = garantirTokenValido('claude', 'disputada', await lerCredenciais('disputada'));
    soltar({ accessToken: 'at-uma-vez', expiresIn: 28_800 });
    const [credencial, resultado] = await Promise.all([pelaRequisicao, pelaTarefa]);
    expect(credencial.accessToken).toBe('at-uma-vez');
    expect(resultado.renovadas).toBe(1);
    expect(executor.refreshCredentials).toHaveBeenCalledTimes(1);
  });

  it('trava ENTRE processos (dois containers no deploy sem queda): o segundo espera no banco e acha o token novo', async () => {
    await conta('dois-processos', { venceEmMs: MIN });
    let soltar: (v: unknown) => void = () => {};
    executor.refreshCredentials.mockReturnValue(new Promise((ok) => (soltar = ok)));
    // Chamada direta à trava do banco: a trava do processo (o mapa em memória) fica de fora, como num outro container.
    const primeiro = renovarComTravaNoBanco(executor, 'claude', 'dois-processos');
    await vi.waitFor(() => expect(executor.refreshCredentials).toHaveBeenCalled());
    const segundo = renovarComTravaNoBanco(executor, 'claude', 'dois-processos');
    await new Promise((r) => setTimeout(r, 200));
    soltar({ accessToken: 'at-de-um-so', refreshToken: 'rt-girado', expiresIn: 28_800 });
    const [a, b] = await Promise.all([primeiro, segundo]);
    expect(a).toMatchObject({ resultado: 'renovado', credenciais: { accessToken: 'at-de-um-so' } });
    expect(b).toMatchObject({ resultado: 'em-dia', credenciais: { accessToken: 'at-de-um-so', refreshToken: 'rt-girado' } });
    expect(executor.refreshCredentials).toHaveBeenCalledTimes(1);
  });
});
