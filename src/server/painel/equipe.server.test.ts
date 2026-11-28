// Equipe contra o Postgres de teste: convite de uso único que cria a conta com a senha de quem foi convidado, troca do
// link ao convidar de novo, vencimento, papéis e remoção com as travas (si mesmo, proprietário).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import type { Ator } from './acao';
import { aceitarConvite, convidar, conviteDoToken, dadosDaEquipe, esquemaDoConvite, mudarPapel, removerDaEquipe, revogarConvite, VALIDADE_DO_CONVITE_MS } from './equipe';

// Senha vira hash pelo better-auth, cujo segredo deriva da chave-mestra (a mesma receita do teste do login).
process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const dono: Ator = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '127.0.0.1' };
const SENHA = 'cavalo-bateria-grampo-42';
const tokenDe = (link: string) => link.split('/convite#token=')[1]!;

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey", "AuditLog", "Invite", "User" RESTART IDENTITY CASCADE');
  await db().user.create({ data: { id: 'dono', name: 'Paulo', email: 'dono@exemplo.com', emailVerified: true, role: 'owner' } });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('convite', () => {
  it('gera um link de uso único; o banco guarda só o hash do token', async () => {
    const { link, expiraEm } = await convidar(esquemaDoConvite.parse({ nome: 'Ana Souza', email: ' Ana@Exemplo.com ', papel: 'operator' }), dono);
    // O token vai no fragmento (o navegador não o manda ao servidor: não cai em log do proxy).
    expect(link).toMatch(/\/convite#token=[\w-]{20,}$/);
    expect(expiraEm.getTime() - Date.now()).toBeGreaterThan(VALIDADE_DO_CONVITE_MS - 60_000);
    const linha = await db().invite.findUnique({ where: { email: 'ana@exemplo.com' } });
    expect(linha?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(linha?.tokenHash).not.toContain(tokenDe(link));
    expect(await conviteDoToken(tokenDe(link))).toMatchObject({ nome: 'Ana Souza', email: 'ana@exemplo.com', papel: 'operator' });
  });

  it('convidar de novo troca o link: o anterior deixa de valer', async () => {
    const primeiro = (await db().invite.findUnique({ where: { email: 'ana@exemplo.com' } }))!.tokenHash;
    const { link } = await convidar(esquemaDoConvite.parse({ nome: 'Ana Souza', email: 'ana@exemplo.com', papel: 'admin' }), dono);
    expect(await db().invite.count()).toBe(1);
    expect((await db().invite.findUnique({ where: { email: 'ana@exemplo.com' } }))!.tokenHash).not.toBe(primeiro);
    expect(await conviteDoToken(tokenDe(link))).toMatchObject({ papel: 'admin' });
  });

  it('aceitar cria a conta com a senha da pessoa, uma vez só, mesmo com dois envios juntos', async () => {
    const { link } = await convidar(esquemaDoConvite.parse({ nome: 'Bia Lima', email: 'bia@exemplo.com', papel: 'viewer' }), dono);
    const token = tokenDe(link);
    const [a, b] = await Promise.allSettled([aceitarConvite({ token, senha: SENHA }), aceitarConvite({ token, senha: SENHA })]);
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
    const bia = await db().user.findUnique({ where: { email: 'bia@exemplo.com' }, include: { accounts: true } });
    expect(bia?.role).toBe('viewer');
    expect(bia?.accounts[0]?.password).toBeTruthy();
    expect(await db().invite.findUnique({ where: { email: 'bia@exemplo.com' } })).toBeNull();
    await expect(aceitarConvite({ token, senha: SENHA })).rejects.toThrow(/não vale mais/);
  });

  it('senha fraca é recusada e o convite continua valendo', async () => {
    const { link } = await convidar(esquemaDoConvite.parse({ nome: 'Caio Reis', email: 'caio@exemplo.com', papel: 'viewer' }), dono);
    await expect(aceitarConvite({ token: tokenDe(link), senha: '123' })).rejects.toThrow();
    expect(await conviteDoToken(tokenDe(link))).not.toBeNull();
    await revogarConvite((await db().invite.findUnique({ where: { email: 'caio@exemplo.com' } }))!.id, dono);
    expect(await conviteDoToken(tokenDe(link))).toBeNull();
  });

  it('vencido não abre; e-mail que já é da equipe não é convidado', async () => {
    const { link } = await convidar(esquemaDoConvite.parse({ nome: 'Duda', email: 'duda@exemplo.com', papel: 'viewer' }), dono);
    expect(await conviteDoToken(tokenDe(link), Date.now() + VALIDADE_DO_CONVITE_MS + 1000)).toBeNull();
    await expect(convidar(esquemaDoConvite.parse({ nome: 'Bia', email: 'bia@exemplo.com', papel: 'admin' }), dono)).rejects.toThrow(/Já existe/);
    expect(() => esquemaDoConvite.parse({ nome: 'X Dono', email: 'x@exemplo.com', papel: 'owner' })).toThrow();
  });
});

describe('papéis e remoção', () => {
  it('muda o papel com auditoria; ninguém mexe em si mesmo nem no proprietário', async () => {
    const bia = (await db().user.findUnique({ where: { email: 'bia@exemplo.com' } }))!;
    await mudarPapel(bia.id, 'operator', dono);
    expect((await db().user.findUnique({ where: { id: bia.id } }))?.role).toBe('operator');
    expect((await db().auditLog.findFirst({ where: { action: 'equipe.papel' } }))?.before).toEqual({ papel: 'viewer' });
    await expect(mudarPapel('dono', 'viewer', dono)).rejects.toThrow(/a si mesmo/);
    const comoBia: Ator = { id: bia.id, nome: 'Bia', email: bia.email, papel: 'admin', doisFatores: false, ip: null };
    await expect(mudarPapel('dono', 'viewer', comoBia)).rejects.toThrow(/proprietário/);
    await expect(removerDaEquipe('dono', comoBia)).rejects.toThrow(/proprietário/);
  });

  it('a lista mostra membros, convites pendentes e quem é você', async () => {
    const d = await dadosDaEquipe('dono');
    expect(d.membros.map((m) => [m.email, m.papel, m.voce])).toEqual([
      ['dono@exemplo.com', 'owner', true],
      ['bia@exemplo.com', 'operator', false],
    ]);
    expect(d.convites.map((c) => c.email).sort()).toEqual(['ana@exemplo.com', 'duda@exemplo.com']);
  });

  it('remover derruba as sessões junto', async () => {
    const bia = (await db().user.findUnique({ where: { email: 'bia@exemplo.com' } }))!;
    await db().session.create({ data: { id: 's1', token: 't1', userId: bia.id, expiresAt: new Date(Date.now() + 3_600_000) } });
    await removerDaEquipe(bia.id, dono);
    expect(await db().user.findUnique({ where: { id: bia.id } })).toBeNull();
    expect(await db().session.count({ where: { userId: bia.id } })).toBe(0);
  });
});
