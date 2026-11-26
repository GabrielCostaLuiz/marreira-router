// Cofre e KV do motor contra o Postgres de teste (banco mrouter_teste).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { makeKv } from '@/upstream/shims/kvStore';
import { Cofre, repositorioPostgres } from './index';

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey", "KvEntry" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await db().$disconnect();
});

describe('cofre no Postgres', () => {
  it('guarda a chave de dados embrulhada e outro processo decifra com a mesma chave mestra', async () => {
    const mestra = randomBytes(32);
    const { dados, dataKeyId } = await new Cofre(mestra, repositorioPostgres).cifrarCredencial('conta-1', { apiKey: 'sk-secreta' });
    const linhas = await db().dataKey.findMany();
    expect(linhas).toHaveLength(1);
    expect(Buffer.from(linhas[0]!.wrapped).includes(Buffer.from('sk-secreta'))).toBe(false);
    expect(await new Cofre(mestra, repositorioPostgres).decifrarCredencial('conta-1', dados, dataKeyId)).toEqual({ apiKey: 'sk-secreta' });
  });

  it('rotação aposenta a chave antiga no banco e as duas seguem decifrando', async () => {
    const cofre = new Cofre(randomBytes(32), repositorioPostgres);
    const antiga = await cofre.cifrarCredencial('conta-1', { apiKey: 'a' });
    await cofre.rotacionarChaveDeDados();
    const nova = await cofre.cifrarCredencial('conta-2', { apiKey: 'b' });
    const linhas = await db().dataKey.findMany({ orderBy: { id: 'asc' } });
    expect(linhas.map((l) => l.retiredAt !== null)).toEqual([true, false]);
    expect(await cofre.decifrarCredencial('conta-1', antiga.dados, antiga.dataKeyId)).toEqual({ apiKey: 'a' });
    expect(await cofre.decifrarCredencial('conta-2', nova.dados, nova.dataKeyId)).toEqual({ apiKey: 'b' });
  });
});

describe('KV do motor do 9router no Postgres', () => {
  it('get/set/setMany/getAll/remove/clear por escopo, sem vazar entre escopos', async () => {
    const kv = makeKv('assinaturas');
    const outro = makeKv('outro');
    expect(await kv.get('x', 'reserva')).toBe('reserva');
    await kv.set('x', { a: 1 });
    await kv.setMany({ y: [1, 2], z: 'texto' });
    await outro.set('x', 'do outro');
    expect(await kv.get('x')).toEqual({ a: 1 });
    expect(await kv.getAll()).toEqual({ x: { a: 1 }, y: [1, 2], z: 'texto' });
    await kv.remove('y');
    expect(Object.keys(await kv.getAll()).sort()).toEqual(['x', 'z']);
    await kv.clear();
    expect(await kv.getAll()).toEqual({});
    expect(await outro.get('x')).toBe('do outro');
  });
});
