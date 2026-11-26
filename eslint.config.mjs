import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// `vendor/9router/` é a cópia do motor do 9router (JS do upstream, não é código nosso): fica fora do lint e do
// typecheck, e a suíte de contrato (`src/upstream/`) é quem garante que ele funciona.
const config = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'test-results/**',
    'next-env.d.ts',
    'src/generated/**',
    'vendor/**',
    'docs/**',
    '.claude/**',
  ]),
]);

export default config;
