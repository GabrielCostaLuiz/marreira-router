// Faxina contra o Postgres de teste: apaga só o que passou da retenção configurada, com as tentativas junto, e não
// toca no uso diário (base dos orçamentos).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { faxinaDoRegistro } from './faxina';

const DIA = 86_400_000;
const agora = Date.parse('2026-11-26T12:00:00Z');

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "Settings" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: { security: { retentionDays: 7 } } } });
  const log = (id: string, diasAtras: number) =>
    db().requestLog.create({ data: { id, at: new Date(agora - diasAtras * DIA), endpoint: '/v1/messages', requestedModel: 'x', stream: false, latencyMs: 1, status: 200, trace: [] } });
  await log('novo', 1);
  await log('quase', 6.9);
  await log('velho', 8);
  await log('muito-velho', 40);
  await db().requestAttempt.create({ data: { requestId: 'velho', position: 1, stageIndex: 0, accountId: 'a', model: 'x', outcome: 'ok' } });
  await db().usageDaily.create({ data: { day: new Date('2026-10-01T00:00:00Z'), keyId: 'k', accountId: 'a', model: 'x', requests: 1 } });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('faxina do registro', () => {
  it('apaga o que passou da retenção, com as tentativas, e preserva o uso diário', async () => {
    const r = await faxinaDoRegistro(agora);
    expect(r.apagadas).toBe(2);
    expect((await db().requestLog.findMany({ orderBy: { at: 'desc' }, select: { id: true } })).map((l) => l.id)).toEqual(['novo', 'quase']);
    expect(await db().requestAttempt.count()).toBe(0);
    expect(await db().usageDaily.count()).toBe(1);
  });

  it('rodar de novo não apaga mais nada', async () => {
    expect((await faxinaDoRegistro(agora)).apagadas).toBe(0);
  });
});
