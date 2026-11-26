// globalSetup do projeto `server` do Vitest: cria o banco de teste se faltar e aplica as migrações (uma vez por
// execução). Precisa do Postgres de pé (`pnpm db:up`).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { nomeDoBanco, SUFIXO_DE_TESTE } from './banco-de-teste.ts';

const raiz = fileURLToPath(new URL('../..', import.meta.url));

// O globalSetup roda no processo principal: o `env` do projeto não está em process.env, vem no próprio projeto.
export default async function prepararBancoDeTeste(projeto: TestProject): Promise<void> {
  const url = projeto.config.env?.DATABASE_URL;
  if (!url || !nomeDoBanco(url).endsWith(SUFIXO_DE_TESTE)) {
    throw new Error(`O projeto server só roda em banco *${SUFIXO_DE_TESTE}; veio ${url ? nomeDoBanco(url) : 'nenhum'}.`);
  }
  const nome = nomeDoBanco(url);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const cliente = new pg.Client({ connectionString: admin.toString() });
  try {
    await cliente.connect();
  } catch (erro) {
    throw new Error(`Postgres de teste fora do ar (${admin.host}). Suba com \`pnpm db:up\`. ${(erro as Error).message}`);
  }
  try {
    const existe = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [nome]);
    if (existe.rowCount === 0) await cliente.query(`CREATE DATABASE "${nome.replace(/"/g, '')}"`);
  } finally {
    await cliente.end();
  }
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: raiz,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
}
