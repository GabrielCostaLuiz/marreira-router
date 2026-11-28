// Proxy do Next 16 (o antigo middleware; roda no runtime Node). Só ADIANTA o caminho de quem chega ao painel sem
// cookie de sessão, mandando para /entrar com a volta. Quem confere a sessão de verdade é o layout do painel: cookie
// presente não prova nada (pode ter expirado ou sido revogado).
import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const destino = new URL('/entrar', request.url);
  const volta = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (volta !== '/') destino.searchParams.set('volta', volta);
  return NextResponse.redirect(destino);
}

export const config = {
  matcher: [
    {
      // Tudo, menos a API (a /v1 tem a própria chave), os arquivos do Next, os logotipos dos provedores (públicos, do
      // 9router), as telas de entrada (convite incluso) e a skill pública (`/skill`, `/skill.md`).
      source: '/((?!api|v1|_next|logos/|entrar|primeiro-acesso|convite|skill|favicon\\.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
