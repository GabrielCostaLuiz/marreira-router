import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { ProvedorDeResultado } from '@/components/resultado';
import { ProvedorDeIdioma } from '@/i18n/cliente';
import { textosGerais } from '@/i18n/geral';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { COOKIE_DO_TEMA, temaValido } from '@/lib/tema';
import './estilos/tokens.css';
import './estilos/base.css';
import './estilos/components.css';
import './estilos/marreira.css';

const ICONE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230e1316'/%3E%3Cpath d='M3 16h8c4.5 0 6.5-8 11.5-8H29' stroke='%232cc4b2' stroke-width='3' fill='none' stroke-linecap='round'/%3E%3Cpath d='M11 16c4.5 0 6.5 8 11.5 8H29' stroke='%235d6b73' stroke-width='3' fill='none' stroke-linecap='round'/%3E%3Ccircle cx='11' cy='16' r='3.8' fill='%232cc4b2'/%3E%3C/svg%3E";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: 'Marreira Router', template: '%s · Marreira Router' },
    description: (await textosDe(textosGerais)).descricao,
    icons: { icon: ICONE },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Tema e idioma decididos no servidor: a primeira pintura já sai certa, sem piscar e sem script antes dela.
  const [biscoitos, idioma] = await Promise.all([cookies(), idiomaDoPedido()]);
  const tema = temaValido(biscoitos.get(COOKIE_DO_TEMA)?.value);
  return (
    <html lang={idioma} data-theme={tema} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ProvedorDeIdioma idioma={idioma}>
          <ProvedorDeResultado>{children}</ProvedorDeResultado>
        </ProvedorDeIdioma>
      </body>
    </html>
  );
}
