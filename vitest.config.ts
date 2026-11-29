import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { aliasesDoTsconfig } from './tools/aliases-do-tsconfig.ts';
import { lerArquivosDeEnv } from './tools/arquivos-de-env.ts';
import { urlDoBancoDeTeste } from './tools/vitest/banco-de-teste.ts';

const raiz = fileURLToPath(new URL('.', import.meta.url));
const FORA = [...configDefaults.exclude, 'vendor/**', 'docs/**', '.claude/**'];
const SERVIDOR = ['src/**/*.server.test.ts'];
const QUER_DEMO = process.argv.some((a) => a === 'demo' || a === '--project=demo');
const QUER_CARGA = process.argv.some((a) => a === 'carga' || a === '--project=carga');
const QUER_IMPORTAR = process.argv.some((a) => a === 'importar' || a === '--project=importar');

// O projeto `server` usa o Postgres real, mas SEMPRE o banco de teste derivado do `.env` (mrouter → mrouter_teste).
const urlDeDesenvolvimento = process.env.DATABASE_URL ?? lerArquivosDeEnv(raiz).DATABASE_URL ?? 'postgresql://mrouter@127.0.0.1:55440/mrouter';

export default defineConfig({
  // Aliases derivados dos `paths` do tsconfig.json (fonte única; ver tools/aliases-do-tsconfig.ts).
  resolve: { alias: aliasesDoTsconfig(raiz) },
  test: {
    // O provedor de mentira escuta em 127.0.0.1: liberado como servidor local (o bloqueio de destino interno tem teste próprio).
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent', MR_DESTINOS_INTERNOS: '127.0.0.1' },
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
          env: { NODE_ENV: 'test', LOG_LEVEL: 'silent', MR_DESTINOS_INTERNOS: '127.0.0.1', DATABASE_URL: urlDoBancoDeTeste(urlDeDesenvolvimento) },
          globalSetup: ['./tools/vitest/preparar-banco-de-teste.ts'],
          setupFiles: ['./tools/vitest/exigir-banco-de-teste.ts'],
        },
      },
      // `pnpm demo:semear`: popula o banco de teste para conferir as telas. Só existe quando pedido pelo nome.
      ...(QUER_DEMO
        ? [
            {
              extends: true,
              test: {
                name: 'demo',
                include: ['tools/demo/*.demo.ts'],
                // A chave-mestra do .env: o servidor de pé (next start) precisa abrir as credenciais semeadas.
                env: { NODE_ENV: 'test' as const, LOG_LEVEL: 'silent', DATABASE_URL: urlDoBancoDeTeste(urlDeDesenvolvimento), MR_MASTER_KEY: lerArquivosDeEnv(raiz).MR_MASTER_KEY ?? '' },
                globalSetup: ['./tools/vitest/preparar-banco-de-teste.ts'],
                setupFiles: ['./tools/vitest/exigir-banco-de-teste.ts'],
              },
            },
          ]
        : []),
      // `pnpm carga`: mede as fases do proxy no banco de teste, contra o provedor falso. Só existe quando pedido pelo nome.
      ...(QUER_CARGA
        ? [
            {
              extends: true,
              test: {
                name: 'carga',
                include: ['tools/carga/*.carga.ts'],
                env: { NODE_ENV: 'test' as const, LOG_LEVEL: 'silent', MR_DESTINOS_INTERNOS: '127.0.0.1', DATABASE_URL: urlDoBancoDeTeste(urlDeDesenvolvimento) },
                globalSetup: ['./tools/vitest/preparar-banco-de-teste.ts'],
                setupFiles: ['./tools/vitest/exigir-banco-de-teste.ts'],
              },
            },
          ]
        : []),
      // `pnpm importar:9router`: importa um 9router no banco do .env (o de desenvolvimento, não o de teste). Só existe
      // quando pedido pelo nome; o próprio arquivo recusa banco que não seja local.
      ...(QUER_IMPORTAR
        ? [
            {
              extends: true,
              test: {
                name: 'importar',
                include: ['tools/importar/*.importar.ts'],
                env: { NODE_ENV: 'test' as const, LOG_LEVEL: 'warn', DATABASE_URL: urlDeDesenvolvimento, MR_MASTER_KEY: lerArquivosDeEnv(raiz).MR_MASTER_KEY ?? '' },
              },
            },
          ]
        : []),
    ],
  },
});
