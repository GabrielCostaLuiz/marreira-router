import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { aliasesDoTsconfig } from './tools/aliases-do-tsconfig.ts';

const raiz = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  // Aliases derivados dos `paths` do tsconfig.json (fonte única; ver tools/aliases-do-tsconfig.ts).
  resolve: { alias: aliasesDoTsconfig(raiz) },
  test: {
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts', 'scripts/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'vendor/**', 'docs/**', '.claude/**'],
    testTimeout: 20_000,
  },
});
