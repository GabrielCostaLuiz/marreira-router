'use client';
// Fronteira de erro de fora do painel (entrar, primeiro acesso, convite, skill). O painel tem a dele, dentro da casca.
import { Icone } from '@/components/icone';

export default function ErroForaDoPainel({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="avulsa">
      <div className="card" role="alert">
        <div className="empty">
          <Icone nome="alert" />
          <strong>Algo quebrou nesta página</strong>
          <p>Tente de novo. Se continuar, recarregue a página.</p>
          <button type="button" className="btn btn--primary" onClick={() => retry()}>
            <Icone nome="refresh" />
            Tentar de novo
          </button>
        </div>
      </div>
    </main>
  );
}
