// Páginas públicas (sem login): a skill para agentes. Moldura simples com a marca; nunca indexada (o layout raiz diz).
import type { ReactNode } from 'react';
import { Marca } from '@/components/icone';
import { textosPublicos } from '@/i18n/publico';
import { textosDe } from '@/i18n/servidor';

export const dynamic = 'force-dynamic';

export default async function LayoutPublico({ children }: { children: ReactNode }) {
  return (
    <div className="publico">
      <header className="publico__topo">
        <Marca />
        <span className="brand-name">
          <strong>Marreira Router</strong>
          <span>{(await textosDe(textosPublicos)).assinatura}</span>
        </span>
      </header>
      <main className="publico__corpo">{children}</main>
    </div>
  );
}
