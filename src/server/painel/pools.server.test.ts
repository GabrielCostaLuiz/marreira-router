// Pools contra o Postgres de teste: criar, editar (troca de membros na ordem), recusa de excluir em uso, auditoria e a
// foto do proxy enxergando a mudança na hora.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import type { Ator } from './acao';
import { criarPool, editarPool, esquemaDoPool, excluirPool, listarPools } from './pools';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ator: Ator = { id: 'u1', nome: 'Paulo', email: 'p@x', papel: 'owner', ip: '127.0.0.1' } as Ator;

beforeAll(async () => {
  await db().$executeRawUnsafe(
    'TRUNCATE "AuditLog", "PoolMember", "Pool", "ComboStage", "Combo", "VirtualModel", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "DataKey", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'cx', upstreamId: 'codex', name: 'OpenAI Codex', kind: 'oauth', models: ['gpt'] } });
  for (const [id, p, alias] of [['a1', 'cc', 'principal'], ['a2', 'cc', 'time-b'], ['b1', 'cx', 'pro']] as const) {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: alias, plan: 'Max', credentials: Uint8Array.from(dados), dataKeyId } });
  }
});

afterAll(async () => {
  await db().$disconnect();
});

const dados = (extra: object = {}) => esquemaDoPool.parse({ nome: 'Claude do time', estrategia: 'quota', sticky: true, membros: ['a2', 'a1'], ...extra });

describe('pools', () => {
  let id = '';

  it('cria com os membros na ordem dada, audita, e o proxy enxerga na hora', async () => {
    id = (await criarPool(dados(), ator)).id;
    const membros = await db().poolMember.findMany({ where: { poolId: id }, orderBy: { position: 'asc' } });
    expect(membros.map((m) => m.accountId)).toEqual(['a2', 'a1']);
    expect((await obterFoto()).foto.pools.find((p) => p.id === id)).toMatchObject({ nome: 'Claude do time', estrategia: 'quota', sticky: true, membros: ['a2', 'a1'] });
    expect(await db().auditLog.count({ where: { action: 'pool.criado', target: id } })).toBe(1);
  });

  it('recusa conta que não existe e lista vazia; a mesma conta duas vezes entra uma', async () => {
    await expect(criarPool(dados({ membros: ['a1', 'fantasma'] }), ator)).rejects.toThrow(/não existe mais/);
    expect(() => dados({ membros: [] })).toThrow(/pelo menos uma conta/);
    const outro = await criarPool(dados({ nome: 'Repetido', membros: ['b1', 'b1'] }), ator);
    expect(await db().poolMember.count({ where: { poolId: outro.id } })).toBe(1);
    await excluirPool(outro.id, ator);
  });

  it('edita: troca nome, estratégia e membros, com antes e depois na auditoria', async () => {
    await editarPool(id, dados({ nome: 'Misturado', estrategia: 'round-robin', sticky: false, membros: ['b1', 'a1'] }), ator);
    const pool = await db().pool.findUnique({ where: { id }, include: { members: { orderBy: { position: 'asc' } } } });
    expect(pool).toMatchObject({ name: 'Misturado', strategy: 'round_robin', sticky: false });
    expect(pool?.members.map((m) => m.accountId)).toEqual(['b1', 'a1']);
    const log = await db().auditLog.findFirst({ where: { action: 'pool.editado', target: id } });
    expect(log?.before).toMatchObject({ nome: 'Claude do time', membros: ['a2', 'a1'] });
    expect(log?.after).toMatchObject({ nome: 'Misturado', membros: ['b1', 'a1'] });
  });

  it('excluir em uso é recusado com quem usa; livre, exclui e as contas ficam', async () => {
    await db().combo.create({ data: { id: 'dev', stages: { create: [{ position: 0, model: 'opus', target: { type: 'pool', id }, strategy: 'priority', advanceOn: [], timeoutS: 30, tries: 1 }] } } });
    const g = gerarChaveDeApi();
    await db().apiKey.create({ data: { name: 'notebook', prefix: g.prefixo, last4: g.ultimos4, hash: cofre().hashDaChaveDeApi(g.valor), scope: { providers: {}, pools: [id] }, models: { mode: 'all' }, limits: {}, security: {} } });
    await expect(excluirPool(id, ator)).rejects.toThrow(/combo dev; chave "notebook"/);

    const lista = await listarPools();
    expect(lista.pools[0]?.usadoPor).toEqual({ combos: ['dev'], virtuais: [], chaves: ['notebook'] });
    expect(lista.pools[0]?.membros.map((m) => m.ref)).toEqual(['cx@pro', 'cc@principal']);
    expect(lista.pools[0]).toMatchObject({ atendendo: 2, provedores: 2 });

    await db().combo.delete({ where: { id: 'dev' } });
    await db().apiKey.deleteMany();
    await excluirPool(id, ator);
    expect(await db().pool.count()).toBe(0);
    expect(await db().account.count()).toBe(3);
  });
});
