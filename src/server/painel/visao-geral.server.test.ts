// Visão geral contra o Postgres de teste: números do período, séries por balde, o que pede atenção e a economia por
// tipo de conta, tudo do registro real.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { somarDias } from '@/lib/periodos';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { inicioDoDiaEDoMes } from '@/server/proxy/chave';
import { periodoDaUrl } from '@/lib/periodos';
import { resumoDaVisaoGeral } from './visao-geral';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const AGORA = Date.now();
const HORA = 3_600_000;

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "QuotaWindow", "Account", "Provider", "ApiKey", "UsageDaily", "StatsDaily", "DataKey", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'or', upstreamId: 'openrouter', name: 'OpenRouter', kind: 'apikey', models: ['x'] } });
  const conta = async (id: string, p: string, alias: string, extra: object = {}) => {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId, ...extra } });
  };
  await conta('a1', 'cc', 'principal');
  await conta('a2', 'cc', 'time-b', { status: 'error', circuit: 'open', lastError: '401 do provedor' });
  await conta('o1', 'or', 'uso');
  await db().quotaWindow.create({ data: { accountId: 'a1', label: 'Janela 5 h', usedPct: 92, resetsAt: new Date(AGORA + 2 * HORA) } });
  const log = (id: string, horasAtras: number, extra: object) =>
    db().requestLog.create({ data: { id, at: new Date(AGORA - horasAtras * HORA), endpoint: '/v1/messages', requestedModel: 'opus', stream: false, latencyMs: 1000, trace: [], status: 200, ...extra } });
  await log('r1', 1, { servedAccountId: 'a1', inputTokens: 100, outputTokens: 10, cachedTokens: 50, cacheWriteTokens: 20, costUsd: 0, equivUsd: 0.5, savedTokens: 30, savedEquivUsd: 0.01, compression: { modo: 'aplicar', tokens: 30, usd: 0.01 } });
  await log('r2', 2, { servedAccountId: 'o1', inputTokens: 100, outputTokens: 10, costUsd: 0.2, equivUsd: 0.2, compression: { modo: 'observar', tokens: 70, usd: 0.02 } });
  await log('r3', 3, { status: 403, blockReason: 'IP fora da lista' });
  // Falha de entrega também grava um código: conta contra o sucesso, não como bloqueio.
  await log('r4', 4, { status: 503, blockReason: 'sem_rota' });
  await log('r5', 30, { servedAccountId: 'a1' });
  for (const id of ['a1', 'a2', 'o1']) estadoVivo().esquecer(id);
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('visão geral', () => {
  it('números de 24 h: o bloqueio pela política não conta contra o sucesso; o dia anterior vem para comparar', async () => {
    const r = await resumoDaVisaoGeral('24h', AGORA);
    expect(r).toMatchObject({ total: 4, totalAnterior: 1, bloqueadas: 1, tokens: 220, custo: 0.2, equivalente: 0.7 });
    expect(r.sucesso).toBeCloseTo((2 / 3) * 100);
    expect(r.cachePct).toBe(25);
    expect(r.cacheGravadoPct).toBe(10);
    // O que foi poupado e o que o modo observar pouparia não se misturam.
    expect(r.compressor).toEqual({ poupados: 30, poupadosUsd: 0.01, observados: 70, observadosUsd: 0.02 });
    expect(r.series.requisicoes).toHaveLength(24);
    expect(r.series.requisicoes.reduce((s, x) => s + x, 0)).toBe(4);
    expect(r.economia.find((e) => e.fonte === 'assinatura')?.valor).toBe(0.5);
  });

  it('o que pede atenção: conta com erro primeiro, depois a cota alta; cotas que acabam primeiro', async () => {
    const r = await resumoDaVisaoGeral('24h', AGORA);
    expect(r.atencao.map((a) => [a.lamp, a.titulo])).toEqual([
      ['stop', 'cc@time-b está fora da rota'],
      ['caution', 'cc@principal com 92% da cota'],
    ]);
    expect(r.cotas.map((c) => c.ref)).toEqual(['cc@principal']);
    // 92% de cota: a conta segue atendendo, mas conta como "Cota alta"
    expect(r.contas.contagem).toMatchObject({ ok: 1, warn: 1, error: 1 });
  });

  it('1 h só vê a última hora; período estranho na URL vira 24 h', async () => {
    expect((await resumoDaVisaoGeral('1h', AGORA)).total).toBe(1);
    expect(periodoDaUrl('15d')).toBe('24h');
    // Nome herdado de Object passava no `in` e a página respondia 500 (`PERIODOS.constructor.ms` não existe).
    expect(periodoDaUrl('constructor')).toBe('24h');
    expect(periodoDaUrl('toString')).toBe('24h');
    expect(periodoDaUrl('7d')).toBe('7d');
    // Os três novos são períodos de verdade.
    expect(['30d', '90d', 'tudo'].map(periodoDaUrl)).toEqual(['30d', '90d', 'tudo']);
  });

  it('30 dias, 90 dias e tudo leem o resumo diário: série por dia, e "tudo" não tem período anterior para comparar', async () => {
    const fuso = (await obterFoto()).configuracao.prefs.tz;
    const hoje = inicioDoDiaEDoMes(AGORA, fuso).dia;
    const linha = (dias: number, extra: object) =>
      db().statsDaily.create({ data: { day: new Date(`${somarDias(hoje, -dias)}T00:00:00Z`), keyId: 'k1', accountId: 'a1', model: 'opus', endpoint: '/v1/messages', providerId: 'cc', requests: 10, ok: 9, inputTokens: 1000n, outputTokens: 500n, costUsd: 1, ...extra } });
    await linha(2, {});
    await linha(20, { requests: 4, ok: 4, inputTokens: 100n, outputTokens: 0n, costUsd: 0.5 });
    await linha(45, { requests: 6, ok: 6, inputTokens: 100n, outputTokens: 0n, costUsd: 0.25 });
    try {
      const trinta = await resumoDaVisaoGeral('30d', AGORA);
      expect(trinta).toMatchObject({ total: 14, totalAnterior: 6, granularidade: 'dia', tokens: 1600, exatoDesde: null, semDetalhe: false, p95Aproximado: true, primeiroTokenTipo: 'media' });
      expect(trinta.custo).toBeCloseTo(1.5);
      expect(trinta.series.requisicoes).toHaveLength(30);
      expect(trinta.series.requisicoes.reduce((s, x) => s + x, 0)).toBe(14);
      expect(trinta.passoMs).toBe(86_400_000);

      expect(await resumoDaVisaoGeral('90d', AGORA)).toMatchObject({ total: 20, series: { requisicoes: expect.arrayContaining([6]) } });

      const tudo = await resumoDaVisaoGeral('tudo', AGORA);
      expect(tudo).toMatchObject({ total: 20, totalAnterior: null });
      // 45 dias atrás até hoje: 46 pontos de 1 dia; o primeiro é a linha mais velha.
      expect(tudo.series.requisicoes).toHaveLength(46);
      expect(tudo.series.requisicoes[0]).toBe(6);
    } finally {
      await db().statsDaily.deleteMany();
    }
  });
});
