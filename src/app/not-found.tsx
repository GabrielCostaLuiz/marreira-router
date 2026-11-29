// Endereço que não existe, fora do painel (o painel tem a dele, dentro da casca). Componente de servidor e sem nada
// interativo: o Next manda este arquivo junto com TODAS as rotas.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NaoEncontrada() {
  return (
    <main className="avulsa">
      <div className="card">
        <div className="empty">
          <Icone nome="search" />
          <strong>Página não encontrada</strong>
          <p>Este endereço não existe.</p>
          <Link className="btn btn--primary" href="/">
            Ir para o início
          </Link>
        </div>
      </div>
    </main>
  );
}
