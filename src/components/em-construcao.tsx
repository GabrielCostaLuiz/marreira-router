// Tela do painel que ainda não tem conteúdo (chega na etapa E6). Diz o que vai ter, em vez de uma página vazia.
import type { Area, Tela } from '@/app/(painel)/navegacao';
import { Icone } from './icone';

export function EmConstrucao({ area, tela, oQueVem }: { area: Area; tela: Tela; oQueVem: string }) {
  return (
    <div className="stack-6">
      <header className="page-head">
        <div className="page-head__text">
          <span className="eyebrow t-label">{area.grupo}</span>
          <h1>{tela.rotulo}</h1>
          <p>{oQueVem}</p>
        </div>
      </header>
      <div className="card">
        <div className="empty">
          <Icone nome="info" />
          <strong>Esta tela chega na etapa E6</strong>
          <p>O proxy /v1 já atende com chave, combos e rastro. A tela com os dados reais vem na próxima etapa.</p>
        </div>
      </div>
    </div>
  );
}
