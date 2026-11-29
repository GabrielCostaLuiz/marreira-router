// Endereço do painel que não existe (ou que o papel não alcança: a tela responde como inexistente de propósito).
// Aparece dentro da casca, com o caminho de volta.
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { textosGerais } from '@/i18n/geral';
import { textosDe } from '@/i18n/servidor';

export default async function NaoEncontradaNoPainel() {
  const t = (await textosDe(textosGerais)).naoEncontrada;
  return (
    <div className="card">
      <div className="empty">
        <Icone nome="search" />
        <strong>{t.titulo}</strong>
        <p>{t.doPainel}</p>
        <Link className="btn btn--primary" href="/">
          {t.irParaAVisaoGeral}
        </Link>
      </div>
    </div>
  );
}
