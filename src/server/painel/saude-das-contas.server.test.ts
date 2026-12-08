// Saúde das contas contra o Postgres de teste: blocos de meia hora pelas tentativas reais, latência e sucesso por
// conta, o estado vivo por cima do banco e a lista de falhas.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { estadoDoBloco, saudeDasContas } from './saude-das-contas';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const MEIA_HORA = 30 * 60_000;
// Meio de um bloco: as tentativas abaixo caem longe das bordas.
const AGORA = Math.floor(Date.now() / MEIA_HORA) * MEIA_HORA + MEIA_HORA / 2;

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "QuotaWindow", "Account", "Provider", "ApiKey", "UsageDaily", "StatsDaily", "DataKey", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'gh', upstreamId: 'github', name: 'GitHub Copilot', kind: 'oauth', models: ['gpt'] } });
  const conta = async (id: string, p: string, alias: string, extra: object = {}) => {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId, ...extra } });
  };
  await conta('a1', 'cc', 'principal');
  await conta('a2', 'cc', 'reserva', { status: 'error', circuit: 'open', lastError: '401 do provedor' });
  await conta('g1', 'gh', 'pessoal');
  let n = 0;
  const pedido = async (minutosAtras: number, tentativas: Array<{ conta: string; ok: boolean; status?: number; ms?: number }>) => {
    const id = `r${++n}`;
    const ok = tentativas.some((t) => t.ok);
    await db().requestLog.create({
      data: { id, at: new Date(AGORA - minutosAtras * 60_000), endpoint: '/v1/messages', requestedModel: 'opus', stream: false, latencyMs: 1000, trace: [], status: ok ? 200 : 503, servedAccountId: tentativas.find((t) => t.ok)?.conta ?? null },
    });
    await db().requestAttempt.createMany({
      data: tentativas.map((t, i) => ({ requestId: id, position: i, stageIndex: 0, accountId: t.conta, model: 'opus', outcome: t.ok ? 'ok' : 'failed', status: t.status ?? (t.ok ? 200 : 500), latencyMs: t.ms ?? 100, error: t.ok ? null : `HTTP ${t.status ?? 500}` })),
    });
  };
  // Bloco atual: a1 só sucesso. Bloco anterior: a1 falha e sucesso (degradado). Duas horas atrás: a1 só 429 (espera).
  await pedido(1, [{ conta: 'a1', ok: true, ms: 100 }]);
  await pedido(31, [{ conta: 'a1', ok: false, status: 500 }, { conta: 'a1', ok: true, ms: 300 }]);
  await pedido(121, [{ conta: 'a1', ok: false, status: 429 }, { conta: 'g1', ok: true, ms: 50 }]);
  // Fora das 24 h: não entra em nada.
  await pedido(25 * 60, [{ conta: 'a2', ok: false, status: 500 }]);
  for (const id of ['a1', 'a2', 'g1']) estadoVivo().esquecer(id);
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('saúde das contas', () => {
  it('estado do bloco: nada é sem tráfego, nunca "normal" por falta de dado', () => {
    expect(estadoDoBloco(0, 0, 0)).toBe('off');
    expect(estadoDoBloco(3, 0, 0)).toBe('ok');
    expect(estadoDoBloco(3, 0, 1)).toBe('warn');
    expect(estadoDoBloco(0, 2, 2)).toBe('hold');
    expect(estadoDoBloco(0, 1, 2)).toBe('down');
  });

  it('faixa de 48 blocos pelas tentativas reais, o mais novo no fim', async () => {
    const s = await saudeDasContas(null, AGORA);
    const a1 = s.contas.find((c) => c.id === 'a1')!;
    expect(a1.blocos).toHaveLength(48);
    expect(a1.blocos[47]).toBe('ok');
    expect(a1.blocos[46]).toBe('warn');
    expect(a1.blocos[43]).toBe('hold');
    expect(s.contas.find((c) => c.id === 'a2')!.blocos.every((b) => b === 'off')).toBe(true);
  });

  it('sucesso e latência por conta; circuitos com o estado gravado; falhas das últimas 24 h', async () => {
    const s = await saudeDasContas(null, AGORA);
    const a1 = s.contas.find((c) => c.id === 'a1')!;
    expect(a1.tentativas).toBe(4);
    expect(a1.sucesso).toBe(50);
    expect(a1.p50).toBe(200);
    expect(s.circuitos).toMatchObject({ closed: 2, open: 1 });
    expect(s.falhas.map((f) => [f.conta, f.status])).toEqual([
      ['cc@principal', 500],
      ['cc@principal', 429],
    ]);
  });

  it('gráfico de latência: o provedor da URL, ou o primeiro com tráfego; um id estranho cai no padrão', async () => {
    const padrao = await saudeDasContas(null, AGORA);
    expect(padrao.provedorDoGrafico).toBe('cc');
    expect(padrao.latenciaPorHora).toHaveLength(24);
    expect(padrao.latenciaPorHora.filter((h) => h.p50 !== null).length).toBeGreaterThan(0);
    expect((await saudeDasContas('gh', AGORA)).provedorDoGrafico).toBe('gh');
    expect((await saudeDasContas('nao-existe', AGORA)).provedorDoGrafico).toBe('cc');
  });
});
