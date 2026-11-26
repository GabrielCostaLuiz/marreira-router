import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { aliasesDoTsconfig } from './tools/aliases-do-tsconfig.ts';
import { lerArquivosDeEnv } from './tools/arquivos-de-env.ts';
import { urlDoBancoDeTeste } from './tools/vitest/banco-de-teste.ts';

const raiz = fileURLToPath(new URL('.', import.meta.url));
const FORA = [...configDefaults.exclude, 'vendor/**', 'docs/**', '.claude/**'];
const SERVIDOR = ['src/**/*.server.test.ts'];

// O projeto `server` usa o Postgres real, mas SEMPRE o banco de teste derivado do `.env` (mrouter → mrouter_teste).
const urlDeDesenvolvimento = process.env.DATABASE_URL ?? lerArquivosDeEnv(raiz).DATABASE_URL ?? 'postgresql://mrouter@127.0.0.1:55440/mrouter';

export default defineConfig({
  // Aliases derivados dos `paths` do tsconfig.json (fonte única; ver tools/aliases-do-tsconfig.ts).
  resolve: { alias: aliasesDoTsconfig(raiz) },
  test: {
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
    testTimeout: 20_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts', 'scripts/**/*.test.ts'],
          exclude: [...FORA, ...SERVIDOR],
        },
      },
      {
        extends: true,
        test: {
          name: 'server',
          include: SERVIDOR,
          exclude: FORA,
          fileParallelism: false,
          env: { NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: urlDoBancoDeTeste(urlDeDesenvolvimento) },
          globalSetup: ['./tools/vitest/preparar-banco-de-teste.ts'],
          setupFiles: ['./tools/vitest/exigir-banco-de-teste.ts'],
        },
      },
    ],
  },
});
