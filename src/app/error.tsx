'use client';
// Fronteira de erro de fora do painel (entrar, primeiro acesso, convite, skill). O painel tem a dele, dentro da casca.
import { Icone } from '@/components/icone';
import { useTextos } from '@/i18n/cliente';
import { textosGerais } from '@/i18n/geral';

export default function ErroForaDoPainel({ retry }: { error: unknown; retry: () => void }) {
  const t = useTextos(textosGerais).erro;
  return (
    <main className="avulsa">
      <div className="card" role="alert">
        <div className="empty">
          <Icone nome="alert" />
          <strong>{t.naPagina}</strong>
          <p>{t.naPaginaTexto}</p>
          <button type="button" className="btn btn--primary" onClick={() => retry()}>
            <Icone nome="refresh" />
            {t.tentarDeNovo}
          </button>
        </div>
      </div>
    </main>
  );
}
