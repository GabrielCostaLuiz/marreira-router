// Esqueleto da Visão geral: a saudação e os números vêm do banco (osso); o corpo é o do período pedido na URL.
import { EsqueletoDeBotao, Osso, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { PERIODOS, type Periodo } from '@/server/painel/visao-geral';
import { EsqueletoDoCorpoDaVisaoGeral } from './esqueleto-da-visao-geral';

export default function CarregandoVisaoGeral() {
  return (
    <TelaCarregando>
      <header className="page-head">
        <div className="page-head__text">
          <span className="eyebrow t-label">
            <Osso largura="22ch" />
          </span>
          <h1>
            <Osso largura="11ch" />
          </h1>
          <p>
            <Osso largura="56ch" />
            <br />
            <Osso largura="20ch" />
          </p>
        </div>
        <div className="page-head__actions">
          <EsqueletoDeBotao largura={190} />
        </div>
      </header>

      <EsqueletoPelaBusca
        parametro="periodo"
        padrao="24h"
        porValor={Object.fromEntries((Object.keys(PERIODOS) as Periodo[]).map((p) => [p, <EsqueletoDoCorpoDaVisaoGeral key={p} periodo={p} />]))}
      />
    </TelaCarregando>
  );
}
