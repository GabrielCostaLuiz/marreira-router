import type { NextConfig } from 'next';

// Sem `cacheComponents` de propósito: o painel é todo autenticado (dinâmico) e o `/v1` faz streaming longo; o shell
// estático não traria ganho e traria as armadilhas do 16.x em produção.
const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // `/v1/*` é o endereço que as ferramentas (Claude Code, Codex, SDKs) usam; `/v1beta/*`, o do SDK do Google e do
  // Gemini CLI. Os handlers moram em `/api/v1/*` e `/api/v1beta/*`.
  async rewrites() {
    return [
      { source: '/v1/:path*', destination: '/api/v1/:path*' },
      { source: '/v1beta/:path*', destination: '/api/v1beta/:path*' },
    ];
  },
};

export default config;
