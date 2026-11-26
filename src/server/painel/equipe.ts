// Equipe do painel: quem entra e com que papel. Entrada só por convite: um link de uso único (o token vive só no link;
// o banco guarda o SHA-256), que vence em 3 dias e cria o usuário com a senha que a própria pessoa escolhe. Ninguém
// muda o próprio papel, o proprietário não muda nem sai por aqui, e remover derruba as sessões na hora (cascata).
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Papel } from '@/generated/prisma/client';
import { linkPublico } from '@/lib/url';
import { auditar } from '@/server/auditoria';
import { criarUsuarioComSenha, DadoRecusado } from '@/server/auth/usuarios';
import { db } from '@/server/db';
import { Recusa, type Ator } from './acao';

export const VALIDADE_DO_CONVITE_MS = 3 * 86_400_000;
/** Proprietário não se convida: a instância tem um dono, o do primeiro acesso. */
export const PAPEIS_DA_EQUIPE = ['admin', 'finance', 'operator', 'viewer'] as const satisfies readonly Papel[];

const esquemaPapel = z.enum(PAPEIS_DA_EQUIPE, 'papel inválido');

export const esquemaDoConvite = z.object({
  nome: z.string().trim().min(2, 'Informe o nome de quem você está convidando.').max(80),
  email: z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.')),
  papel: esquemaPapel,
});
export type FormularioDoConvite = z.infer<typeof esquemaDoConvite>;

const hashDoToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function convidar(d: FormularioDoConvite, ator: Ator, agora = Date.now()): Promise<{ link: string; expiraEm: Date }> {
  if (await db().user.findUnique({ where: { email: d.email }, select: { id: true } })) throw new Recusa('Já existe alguém na equipe com este e-mail.', 'Já faz parte da equipe');
  const token = randomBytes(24).toString('base64url');
  const expiraEm = new Date(agora + VALIDADE_DO_CONVITE_MS);
  const dados = { name: d.nome, role: d.papel, tokenHash: hashDoToken(token), expiresAt: expiraEm, createdById: ator.id };
  // Convidar de novo o mesmo e-mail troca o link: o anterior deixa de valer.
  await db().invite.upsert({ where: { email: d.email }, create: { email: d.email, ...dados }, update: { ...dados, createdAt: new Date(agora) } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'equipe.convidou', alvo: d.email, detalhe: d.nome, ip: ator.ip, depois: { nome: d.nome, papel: d.papel, expiraEm } });
  return { link: linkPublico(`/convite/${token}`), expiraEm };
}

export async function revogarConvite(id: string, ator: Ator): Promise<void> {
  const convite = await db().invite.findUnique({ where: { id } });
  if (!convite) throw new Recusa('Este convite não existe mais (já foi aceito ou revogado).', 'Convite não encontrado');
  await db().invite.delete({ where: { id } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'equipe.convite-revogado', alvo: convite.email, ip: ator.ip, antes: { nome: convite.name, papel: convite.role } });
}

async function membroQueDaParaMexer(userId: string, ator: Ator, verbo: string) {
  const membro = await db().user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, role: true } });
  if (!membro) throw new Recusa('Esta pessoa não está mais na equipe.', 'Não encontrado');
  if (membro.id === ator.id) throw new Recusa(`Você não pode ${verbo} a si mesmo. Peça a outra pessoa com acesso à equipe.`, 'Não é possível');
  if (membro.role === 'owner') throw new Recusa(`O proprietário não pode ${verbo === 'remover' ? 'ser removido' : 'mudar de papel'} por aqui.`, 'Não é possível');
  return membro;
}

export async function mudarPapel(userId: string, papel: (typeof PAPEIS_DA_EQUIPE)[number], ator: Ator): Promise<void> {
  const membro = await membroQueDaParaMexer(userId, ator, 'mudar o papel de');
  if (membro.role === papel) return;
  await db().user.update({ where: { id: userId }, data: { role: papel } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'equipe.papel', alvo: membro.email, detalhe: membro.name, ip: ator.ip, antes: { papel: membro.role }, depois: { papel } });
}

export async function removerDaEquipe(userId: string, ator: Ator): Promise<void> {
  const membro = await membroQueDaParaMexer(userId, ator, 'remover');
  // Cascata: sessões, credencial, 2FA e chaves de acesso saem junto; a pessoa cai na próxima requisição.
  await db().user.delete({ where: { id: userId } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'equipe.removeu', alvo: membro.email, detalhe: membro.name, ip: ator.ip, antes: { nome: membro.name, papel: membro.role } });
}

// ─── Do lado de quem foi convidado ──────────────────────────────────────────────────────────────────────────────

export async function conviteDoToken(token: string, agora = Date.now()) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const c = await db().invite.findUnique({ where: { tokenHash: hashDoToken(token) }, select: { name: true, email: true, role: true, expiresAt: true } });
  if (!c || c.expiresAt.getTime() <= agora) return null;
  return { nome: c.name, email: c.email, papel: c.role, expiraEm: c.expiresAt };
}

export async function aceitarConvite(dados: { token: string; senha: string; ip?: string | null }, agora = Date.now()): Promise<{ email: string }> {
  const convite = await conviteDoToken(dados.token, agora);
  if (!convite) throw new DadoRecusado('Este convite não vale mais (vencido, revogado ou já usado). Peça um novo a quem convidou.');
  const tokenHash = hashDoToken(dados.token);
  const criado = await criarUsuarioComSenha({ nome: convite.nome, email: convite.email, senha: dados.senha, papel: convite.papel }, async (tx) => {
    // Uso único mesmo com dois envios ao mesmo tempo: só um apaga o convite; o outro cai aqui.
    const { count } = await tx.invite.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date(agora) } } });
    if (count !== 1) throw new DadoRecusado('Este convite acabou de ser usado. Entre com o e-mail e a senha.');
  });
  await auditar({ atorId: criado.id, atorNome: convite.nome, acao: 'equipe.entrou', alvo: convite.email, detalhe: `aceitou o convite como ${convite.papel}`, ip: dados.ip ?? null });
  return { email: convite.email };
}

// ─── Leitura para a tela ────────────────────────────────────────────────────────────────────────────────────────

export async function dadosDaEquipe(atorId: string, agora = Date.now()) {
  const [membros, convites, acessos, passkeys] = await Promise.all([
    db().user.findMany({ orderBy: [{ createdAt: 'asc' }], select: { id: true, name: true, email: true, role: true, twoFactorEnabled: true, lockedUntil: true } }),
    db().invite.findMany({ orderBy: { createdAt: 'desc' } }),
    // Último acesso = última entrada que deu certo (a sessão some ao sair; a auditoria fica).
    db().$queryRaw<Array<{ id: string; at: Date }>>`SELECT DISTINCT ON ("actorId") "actorId" AS id, at FROM "AuditLog" WHERE action = 'login.ok' AND "actorId" IS NOT NULL ORDER BY "actorId", at DESC`,
    db().passkey.groupBy({ by: ['userId'], _count: { _all: true } }),
  ]);
  const ultimo = new Map(acessos.map((a) => [a.id, a.at]));
  const chaves = new Map(passkeys.map((p) => [p.userId, p._count._all]));
  return {
    membros: membros.map((m) => ({
      id: m.id,
      nome: m.name,
      email: m.email,
      papel: m.role,
      doisFatores: !!m.twoFactorEnabled,
      chavesDeAcesso: chaves.get(m.id) ?? 0,
      travadaAte: m.lockedUntil && m.lockedUntil.getTime() > agora ? m.lockedUntil : null,
      ultimoAcesso: ultimo.get(m.id) ?? null,
      voce: m.id === atorId,
    })),
    convites: convites.map((c) => ({ id: c.id, nome: c.name, email: c.email, papel: c.role, expiraEm: c.expiresAt, vencido: c.expiresAt.getTime() <= agora })),
  };
}

export type DadosDaEquipe = Awaited<ReturnType<typeof dadosDaEquipe>>;
