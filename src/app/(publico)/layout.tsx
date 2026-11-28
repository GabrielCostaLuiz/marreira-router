// Páginas públicas (sem login): a skill para agentes. Moldura simples com a marca; nunca indexada (o layout raiz diz).
import type { ReactNode } from 'react';
import { Marca } from '@/components/icone';

export const dynamic = 'force-dynamic';

export default function LayoutPublico({ children }: { children: ReactNode }) {
  return (
    <div className="publico">
      <header className="publico__topo">
        <Marca />
        <span className="brand-name">
          <strong>Marreira Router</strong>
          <span>roteador de IA</span>
        </span>
      </header>
      <main className="publico__corpo">{children}</main>
    </div>
  );
}
