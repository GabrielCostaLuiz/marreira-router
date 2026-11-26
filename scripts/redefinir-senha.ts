// Redefine a senha de um usuário do painel pelo terminal do SERVIDOR (sem servidor de e-mail, a recuperação é local:
// quem tem acesso ao terminal já é dono da instância).
//
//   NOVA_SENHA='…' pnpm senha:redefinir --email voce@exemplo.com
//
// A senha vem do ambiente, nunca de argumento (argumento aparece no `ps` de quem estiver na máquina). Passa pela mesma
// régua da tela, destrava a conta e encerra as sessões abertas dela.
import { problemaDaSenha } from '../src/lib/senha';
import { logDaArea } from '../src/lib/log';
import { auditar } from '../src/server/auditoria';
import { auth } from '../src/server/auth';
import { db } from '../src/server/db';

const log = logDaArea('senha');

function argumento(nome: string): string | null {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

async function main() {
  const email = argumento('email')?.trim().toLowerCase();
  if (!email) throw new Error('Informe o e-mail: pnpm senha:redefinir --email voce@exemplo.com (a senha nova vai em NOVA_SENHA)');
  const senha = process.env.NOVA_SENHA;
  if (!senha) throw new Error("NOVA_SENHA não definida: NOVA_SENHA='…' pnpm senha:redefinir --email " + email);
  const problema = problemaDaSenha(senha, email);
  if (problema) throw new Error(problema);

  const usuario = await db().user.findUnique({ where: { email }, select: { id: true, name: true } });
  if (!usuario) throw new Error(`Nenhum usuário com o e-mail ${email}.`);
  const hash = await (await auth().$context).password.hash(senha);
  const credencial = await db().authAccount.findFirst({ where: { userId: usuario.id, providerId: 'credential' }, select: { id: true } });
  await db().$transaction([
    credencial
      ? db().authAccount.update({ where: { id: credencial.id }, data: { password: hash } })
      : db().authAccount.create({ data: { id: crypto.randomUUID(), accountId: usuario.id, providerId: 'credential', userId: usuario.id, password: hash } }),
    db().user.update({ where: { id: usuario.id }, data: { failedLogins: 0, lockedUntil: null } }),
    db().session.deleteMany({ where: { userId: usuario.id } }),
  ]);
  await auditar({ atorId: null, atorNome: 'terminal do servidor', acao: 'senha.redefinida', alvo: usuario.name, detalhe: 'senha redefinida pelo terminal; sessões encerradas' });
  log.info({ email }, 'senha redefinida; a conta foi destravada e as sessões abertas, encerradas');
}

main()
  .catch((erro: unknown) => {
    log.error({ erro: (erro as Error).message }, 'não foi possível redefinir a senha');
    process.exitCode = 1;
  })
  .finally(() => db().$disconnect());
