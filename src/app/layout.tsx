import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { ProvedorDeResultado } from '@/components/resultado';
import { COOKIE_DO_TEMA, temaValido } from '@/lib/tema';
import './estilos/tokens.css';
import './estilos/base.css';
import './estilos/components.css';
import './estilos/marreira.css';

const ICONE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230e1316'/%3E%3Cpath d='M3 16h8c4.5 0 6.5-8 11.5-8H29' stroke='%232cc4b2' stroke-width='3' fill='none' stroke-linecap='round'/%3E%3Cpath d='M11 16c4.5 0 6.5 8 11.5 8H29' stroke='%235d6b73' stroke-width='3' fill='none' stroke-linecap='round'/%3E%3Ccircle cx='11' cy='16' r='3.8' fill='%232cc4b2'/%3E%3C/svg%3E";

export const metadata: Metadata = {
  title: { default: 'Marreira Router', template: '%s · Marreira Router' },
  description: 'Roteador de IA self-hosted: um endpoint, várias contas, vários provedores.',
  icons: { icon: ICONE },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const tema = temaValido((await cookies()).get(COOKIE_DO_TEMA)?.value);
  return (
    <html lang="pt-BR" data-theme={tema} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ProvedorDeResultado>{children}</ProvedorDeResultado>
      </body>
    </html>
  );
}
