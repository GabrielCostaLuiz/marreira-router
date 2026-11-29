// Seed de DESENVOLVIMENTO: uma conta de proprietário, sem passar pelo primeiro acesso. Nada é literal: e-mail, nome e senha
// vêm de SEED_EMAIL, SEED_NOME e SEED_PASSWORD (os dois primeiros podem morar no .env; a senha, lida na hora de um arquivo
// fora do repositório: `SEED_PASSWORD="$(cat <arquivo>)" pnpm db:seed`). Sem eles, o seed para com erro em vez de
// inventar. Idempotente: se a conta já existe, não mexe.
//
// A senha de desenvolvimento pode ser mais curta que a régua de 12 caracteres do painel: aqui a régua de força não vale
// (mínimo 8). Por isso o seed SÓ roda contra banco local; produção nasce pelo primeiro acesso, com a régua inteira.
import { logDaArea } from '../src/lib/log';
import { db } from '../src/server/db';
import { criarUsuarioComSenha } from '../src/server/auth/usuarios';

const log = logDaArea('seed');

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? 'postgresql://sem-url').hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`seed de desenvolvimento recusado: o banco não é local (${host})`);
  const email = process.env.SEED_EMAIL?.trim().toLowerCase();
  const senha = process.env.SEED_PASSWORD;
  if (!email || !senha) throw new Error('defina SEED_EMAIL e SEED_PASSWORD: SEED_EMAIL=voce@exemplo.com SEED_PASSWORD="$(cat <arquivo>)" pnpm db:seed');
  if (await db().user.findUnique({ where: { email }, select: { id: true } })) {
    log.info({ email }, 'conta de teste já existe: nada a fazer');
    return;
  }
  await criarUsuarioComSenha({ nome: process.env.SEED_NOME?.trim() || email.split('@')[0]!, email, senha, papel: 'owner' }, undefined, { semReguaDeForca: true });
  log.info({ email }, 'conta de teste criada (proprietário)');
}

main()
  .catch((erro: unknown) => {
    log.error({ erro: (erro as Error).message }, 'seed falhou');
    process.exitCode = 1;
  })
  .finally(() => db().$disconnect());
