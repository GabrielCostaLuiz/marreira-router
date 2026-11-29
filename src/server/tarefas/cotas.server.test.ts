// Leitura de cota em segundo plano contra o Postgres de teste. Só a leitura no provedor (que chamaria a API de uso de
// verdade) é trocada por um dublê; credencial, cofre, gravação, foto e estado são o caminho real.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { obterFoto } from '@/server/foto';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const motor = vi.hoisted(() => ({ lerCotaNoProvedor: vi.fn() }));
vi.mock('@/upstream', async (original) => ({ ...(await original<typeof import('@/upstream')>()), ...motor }));

const { lerCotas, esquecerProvedoresSemLeitor } = await import('./cotas');
const { esquecerCredencial } = await import('@/server/proxy/credenciais');

const MIN = 60_000;
const DIA = 86_400_000;
const renova = new Date('2026-12-01T00:00:00.000Z');

async function conta(id: string, providerId: string, opcoes: { usadaHaMs?: number | null; status?: 'ok' | 'paused' } = {}) {
  const credencial = { accessToken: `at-${id}`, refreshToken: `rt-${id}`, expiresAt: new Date(Date.now() + DIA).toISOString(), lastRefreshAt: new Date().toISOString() };
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, credencial);
  const usadaHaMs = opcoes.usadaHaMs === undefined ? MIN : opcoes.usadaHaMs;
  await db().account.create({
    data: { id, providerId, alias: id, label: id, status: opcoes.status ?? 'ok', credentials: Uint8Array.from(dados), dataKeyId, lastUsedAt: usadaHaMs === null ? null : new Date(Date.now() - usadaHaMs) },
  });
}

const janelas = async (id: string) => (await db().quotaWindow.findMany({ where: { accountId: id }, orderBy: { label: 'asc' } })).map((q) => ({ rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt }));

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "QuotaWindow", "Account", "Provider", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['claude-opus-5-5'] } });
  await db().provider.create({ data: { id: 'ds', upstreamId: 'deepseek-semleitor', name: 'Sem leitor', kind: 'apikey', models: ['x'] } });
  for (const id of ['usada', 'importada', 'pausada', 'outra']) estadoVivo().esquecer(id);
  esquecerCredencial();
  esquecerProvedoresSemLeitor();
  vi.clearAllMocks();
  motor.lerCotaNoProvedor.mockImplementation(async (upstreamId: string) =>
    upstreamId === 'claude'
      ? { plano: 'Claude Code', janelas: [{ rotulo: 'Janela de 5 h', usadoPct: 42, renovaEm: renova }, { rotulo: 'Semanal', usadoPct: 93, renovaEm: renova }] }
      : { semLeitura: `Usage API not implemented for ${upstreamId}` },
  );
});

afterAll(async () => {
  await db().$disconnect();
});

describe('leitura de cota em segundo plano', () => {
  it('lê e grava a cota das contas usadas aqui; importada parada e pausada ficam de fora', async () => {
    await conta('usada', 'cc');
    await conta('importada', 'cc', { usadaHaMs: null });
    await conta('pausada', 'cc', { status: 'paused' });
    await expect(lerCotas()).resolves.toEqual({ lidas: 1, semLeitura: 0, falharam: 0 });
    expect(motor.lerCotaNoProvedor).toHaveBeenCalledTimes(1);
    expect(motor.lerCotaNoProvedor).toHaveBeenCalledWith('claude', expect.objectContaining({ accessToken: 'at-usada' }), 'pt-BR');
    expect(await janelas('usada')).toEqual([
      { rotulo: 'Janela de 5 h', usadoPct: 42, renovaEm: renova },
      { rotulo: 'Semanal', usadoPct: 93, renovaEm: renova },
    ]);
    expect(await janelas('importada')).toEqual([]);
    // O plano que o provedor informa vai para a conta (a coluna "Plano e estado" do painel).
    expect((await db().account.findUniqueOrThrow({ where: { id: 'usada' } })).plan).toBe('Claude Code');
  });

  it('a foto do roteador já enxerga a cota nova, e a janela acima de 90% vira "Cota alta"', async () => {
    await conta('usada', 'cc');
    await lerCotas();
    const c = estadoVivo().sobrepor((await obterFoto()).foto, Date.now()).contas.find((x) => x.id === 'usada')!;
    expect(c.cotas).toHaveLength(2);
    expect(c.status).toBe('warn');
  });

  it('janela que o provedor deixou de informar some; a que continua é atualizada', async () => {
    await conta('usada', 'cc');
    await lerCotas();
    motor.lerCotaNoProvedor.mockResolvedValue({ plano: null, janelas: [{ rotulo: 'Janela de 5 h', usadoPct: 5, renovaEm: null }] });
    await lerCotas();
    expect(await janelas('usada')).toEqual([{ rotulo: 'Janela de 5 h', usadoPct: 5, renovaEm: null }]);
  });

  it('provedor sem leitor no motor não é consultado de novo; falha de uma conta não para as outras', async () => {
    await conta('outra', 'ds');
    await conta('usada', 'cc');
    await expect(lerCotas()).resolves.toEqual({ lidas: 1, semLeitura: 1, falharam: 0 });
    motor.lerCotaNoProvedor.mockRejectedValueOnce(new Error('sem rede'));
    await expect(lerCotas()).resolves.toEqual({ lidas: 0, semLeitura: 1, falharam: 1 });
    expect(motor.lerCotaNoProvedor).toHaveBeenCalledTimes(3);
  });
});
