// Os erros conhecidos do banco, provocados DE VERDADE no Postgres de teste: o código que o Prisma devolve é o que a
// função lê, e ele muda entre versões e adaptadores (Prisma 7 com `pg`).
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { recusaDoBanco } from './erro-do-banco';

const falha = (operacao: Promise<unknown>) => operacao.then(() => null, (erro: unknown) => erro);

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Pool" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await db().$disconnect();
});

describe('recusaDoBanco', () => {
  it('valor repetido (dois criando o mesmo id ao mesmo tempo) vira "Já existe"', async () => {
    await db().pool.create({ data: { id: 'p1', name: 'Um' } });
    const erro = await falha(db().pool.create({ data: { id: 'p1', name: 'Outro' } }));
    expect(recusaDoBanco(erro)).toMatchObject({ codigo: 'P2002', titulo: 'Já existe' });
  });

  it('item que sumiu entre a conferência e a gravação vira "Não existe mais"', async () => {
    expect(recusaDoBanco(await falha(db().pool.update({ where: { id: 'sumiu' }, data: { name: 'x' } })))).toMatchObject({ codigo: 'P2025', titulo: 'Não existe mais' });
    expect(recusaDoBanco(await falha(db().pool.delete({ where: { id: 'sumiu' } })))).toMatchObject({ codigo: 'P2025' });
  });

  it('membro de pool apontando para conta que não existe vira "Item em uso"', async () => {
    await db().pool.create({ data: { id: 'p1', name: 'Um' } });
    const erro = await falha(db().poolMember.create({ data: { poolId: 'p1', accountId: 'nao-existe', position: 0 } }));
    expect(recusaDoBanco(erro)).toMatchObject({ codigo: 'P2003', titulo: 'Item em uso' });
  });

  it('o resto continua sendo falha interna', () => {
    expect(recusaDoBanco(new Error('conexão recusada'))).toBeNull();
    expect(recusaDoBanco({ code: 'P1001' })).toBeNull();
    expect(recusaDoBanco({ code: 'constructor' })).toBeNull();
    expect(recusaDoBanco(null)).toBeNull();
    expect(recusaDoBanco('P2002')).toBeNull();
  });
});
