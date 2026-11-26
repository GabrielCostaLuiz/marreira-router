// Seed de DESENVOLVIMENTO: a conta de teste do proprietário. A senha nunca é literal: vem de SEED_PASSWORD, lida em
// tempo de execução (no PC, do cofre: `SEED_PASSWORD="$(cat ~/.secrets/seed-password.txt)" pnpm db:seed`). Sem ela, o
// seed para com erro em vez de inventar uma. Idempotente: se a conta já existe, não mexe.
//
// A senha de seed é anterior à régua de 12 caracteres do painel: aqui a régua de força não vale (mínimo 8). Por isso
// o seed SÓ roda contra banco local; produção nasce pelo primeiro acesso, com a régua inteira.
import { logDaArea } from '../src/lib/log';
import { db } from '../src/server/db';
import { criarUsuarioComSenha } from '../src/server/auth/usuarios';

const log = logDaArea('seed');
const EMAIL = 'contato@marreiradigital.com.br';

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? 'postgresql://sem-url').hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`seed de desenvolvimento recusado: o banco não é local (${host})`);
  const senha = process.env.SEED_PASSWORD;
  if (!senha) throw new Error('SEED_PASSWORD não definida: rode com SEED_PASSWORD="$(cat ~/.secrets/seed-password.txt)" pnpm db:seed');
  if (await db().user.findUnique({ where: { email: EMAIL }, select: { id: true } })) {
    log.info({ email: EMAIL }, 'conta de teste já existe: nada a fazer');
    return;
  }
  await criarUsuarioComSenha({ nome: 'Paulo Marreira', email: EMAIL, senha, papel: 'owner' }, undefined, { semReguaDeForca: true });
  log.info({ email: EMAIL }, 'conta de teste criada (proprietário)');
}

main()
  .catch((erro: unknown) => {
    log.error({ erro: (erro as Error).message }, 'seed falhou');
    process.exitCode = 1;
  })
  .finally(() => db().$disconnect());
