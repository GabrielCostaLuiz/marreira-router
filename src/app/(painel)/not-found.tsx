// Endereço do painel que não existe (ou que o papel não alcança: a tela responde como inexistente de propósito).
// Aparece dentro da casca, com o caminho de volta.
import Link from 'next/link';
import { Icone } from '@/components/icone';

export default function NaoEncontradaNoPainel() {
  return (
    <div className="card">
      <div className="empty">
        <Icone nome="search" />
        <strong>Página não encontrada</strong>
        <p>Este endereço não existe no painel, ou o seu papel não tem acesso a ele.</p>
        <Link className="btn btn--primary" href="/">
          Ir para a Visão geral
        </Link>
      </div>
    </div>
  );
}
