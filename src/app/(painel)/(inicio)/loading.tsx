// Esqueleto da Visão geral: a saudação e os números vêm do banco (osso); o corpo é o do período pedido na URL.
import { EsqueletoDeSeg, Osso, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDe } from '@/i18n/servidor';
import { PERIODO_PADRAO, PERIODOS } from '@/lib/periodos';
import { EsqueletoDoCorpoDaVisaoGeral } from './esqueleto-da-visao-geral';

export default async function CarregandoVisaoGeral() {
  const est = await textosDe(textosDasEstatisticas);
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
          <EsqueletoDeSeg opcoes={PERIODOS.map((p) => est.periodos[p].rotulo)} ativa={PERIODOS.indexOf(PERIODO_PADRAO)} />
        </div>
      </header>

      <EsqueletoPelaBusca
        parametro="periodo"
        padrao="24h"
        porValor={Object.fromEntries(PERIODOS.map((p) => [p, <EsqueletoDoCorpoDaVisaoGeral key={p} periodo={p} />]))}
      />
    </TelaCarregando>
  );
}
