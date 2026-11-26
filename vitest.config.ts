import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

const raiz = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url));

export default defineConfig({
  resolve: {
    alias: { '@': raiz('./src') },
  },
  test: {
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'vendor/**', 'docs/**', '.claude/**'],
    testTimeout: 20_000,
  },
});
