// Endereço que não existe, fora do painel (o painel tem a dele, dentro da casca). Componente de servidor e sem nada
// interativo: o Next manda este arquivo junto com TODAS as rotas.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { textosGerais } from '@/i18n/geral';
import { textosDe } from '@/i18n/servidor';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosGerais)).naoEncontrada.titulo };
}

export default async function NaoEncontrada() {
  const t = (await textosDe(textosGerais)).naoEncontrada;
  return (
    <main className="avulsa">
      <div className="card">
        <div className="empty">
          <Icone nome="search" />
          <strong>{t.titulo}</strong>
          <p>{t.texto}</p>
          <Link className="btn btn--primary" href="/">
            {t.irParaOInicio}
          </Link>
        </div>
      </div>
    </main>
  );
}
