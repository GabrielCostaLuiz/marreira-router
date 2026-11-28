import type { NextConfig } from 'next';

// Sem `cacheComponents` de propósito: o painel é todo autenticado (dinâmico) e o `/v1` faz streaming longo; o shell
// estático não traria ganho e traria as armadilhas do 16.x em produção.
const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // Cabeçalhos de segurança em toda resposta: o painel não abre dentro de iframe de outro site (clickjacking), o
  // navegador não adivinha tipo de arquivo, e o endereço completo não vaza para outro site como Referer. Sem CSP de
  // script de propósito: o Next põe script inline, e uma CSP errada deixa a página em branco só em produção.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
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
