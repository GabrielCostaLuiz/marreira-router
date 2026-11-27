// Dados do mapa de rotas contra o Postgres de teste: trilhos da configuração (o que a chave pode pedir, as contas de
// cada estágio) e o tráfego das últimas 24 h acendendo os que andaram.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIRETO } from '@/lib/mapa-de-rotas';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { dadosDoMapa } from './mapa-de-rotas';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');
const AGORA = Date.now();

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "ComboStage", "Combo", "Account", "Provider", "ApiKey", "DataKey", "Settings", "PoolMember", "Pool" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'or', upstreamId: 'openrouter', name: 'OpenRouter', kind: 'apikey', models: ['x'] } });
  for (const [id, p, alias] of [['a1', 'cc', 'principal'], ['a2', 'cc', 'time-b'], ['o1', 'or', 'uso']] as const) {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId } });
  }
  await db().combo.create({ data: { id: 'dev', stages: { create: [{ position: 0, model: 'opus', target: { type: 'provider', id: 'cc' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 }] } } });
  const chave = (id: string, models: object) => db().apiKey.create({ data: { id, name: id, prefix: id, last4: '0000', hash: `h-${id}`, scope: {}, models, limits: {}, security: {} } });
  await chave('tudo', { mode: 'all' });
  await chave('so-combo', { mode: 'list', list: [], combos: ['dev'] });
  await chave('fixa', { mode: 'all', forced: 'dev' });
  const log = (id: string, keyId: string, comboId: string | null, conta: string | null, horasAtras: number) =>
    db().requestLog.create({ data: { id, at: new Date(AGORA - horasAtras * 3_600_000), keyId, comboId, servedAccountId: conta, endpoint: '/v1/messages', requestedModel: 'x', stream: false, latencyMs: 1, status: 200, trace: [] } });
  await log('r1', 'tudo', 'dev', 'a1', 1);
  await log('r2', 'tudo', 'dev', 'a1', 2);
  await log('r3', 'tudo', null, 'o1', 1);
  await log('velha', 'tudo', null, 'o1', 30);
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('dados do mapa de rotas', () => {
  it('a chave liga ao que pode pedir; o combo, às contas dos estágios; o direto, a quem atendeu', async () => {
    const m = await dadosDoMapa(AGORA);
    const ligacoes = (de: string) => m.arestas.filter((a) => a.de === de).map((a) => a.para).sort();
    expect(ligacoes('tudo')).toEqual([DIRETO, 'dev'].sort());
    expect(ligacoes('so-combo')).toEqual(['dev']);
    expect(ligacoes('fixa')).toEqual(['dev']);
    expect(ligacoes('dev')).toEqual(['a1', 'a2']);
    expect(ligacoes(DIRETO)).toEqual(['o1']);
  });

  it('só as últimas 24 h acendem e contam pedidos', async () => {
    const m = await dadosDoMapa(AGORA);
    const n = (de: string, para: string) => m.arestas.find((a) => a.de === de && a.para === para)?.n;
    expect(n('tudo', 'dev')).toBe(2);
    expect(n('dev', 'a1')).toBe(2);
    expect(n('dev', 'a2')).toBe(0);
    expect(n(DIRETO, 'o1')).toBe(1);
    expect(m.chaves.find((k) => k.id === 'tudo')?.pedidos).toBe(3);
    expect(m.contas.map((c) => c.ref)).toEqual(['cc@principal', 'cc@time-b', 'or@uso']);
  });
});
