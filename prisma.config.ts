import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';
import { carregarArquivosDeEnv } from './tools/arquivos-de-env.ts';

// Prisma 7: a URL do banco mora aqui (não no `datasource` do schema) e o CLI não carrega `.env` sozinho.
// `url` fica opcional de propósito: o `prisma generate` do `postinstall` de um clone limpo (sem `.env`) não precisa de
// banco; `migrate` e afins reclamam sozinhos quando ela falta.
carregarArquivosDeEnv(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
