// Esqueleto de Provedores: as 5 leituras por tipo e uma seção com cartões de provedor (selo, contas, cotas, rodapé).
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeLeituras, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { rotulosDoPedido, textosDe } from '@/i18n/servidor';

function CartaoDeProvedor() {
  return (
    <div className="card prov-card">
      <div className="card__head">
        <Osso largura={48} altura={48} redondo />
        <div className="card__title">
          <h3>
            <Osso largura="10ch" />
          </h3>
          <p>
            <Osso largura="16ch" />
          </p>
        </div>
      </div>
      <div className="card__body">
        <div className="acc-lamps">
          <Osso largura="9ch" />
          <Osso largura="11ch" />
          <Osso largura="8ch" />
        </div>
        <div className="stack-2">
          {[0, 1].map((i) => (
            <span key={i} className="meter">
              <Osso largura="60%" />
              <Osso bloco altura={8} />
            </span>
          ))}
        </div>
      </div>
      <div className="card__foot">
        <Osso largura={96} altura={26} redondo />
        <span className="push t-xs">
          <Osso largura="14ch" />
        </span>
      </div>
    </div>
  );
}

export default async function CarregandoProvedores() {
  const [cabecalhos, { TIPO_DE_PROVEDOR }] = await Promise.all([textosDe(textosDosCabecalhos), rotulosDoPedido()]);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.provedores} acoes={<EsqueletoDeBotao largura={192} />} />
      <EsqueletoDeLeituras leituras={Object.values(TIPO_DE_PROVEDOR).map((tipo) => ({ rotulo: tipo.rotulo }))} />
      <section className="stack">
        <div className="section-title">
          <h2 className="t-label">
            <Osso largura="9ch" />
          </h2>
          <span className="t-xs t-faint">
            <Osso largura="24ch" />
          </span>
        </div>
        <div className="grid-auto">
          <CartaoDeProvedor />
          <CartaoDeProvedor />
          <CartaoDeProvedor />
        </div>
      </section>
    </TelaCarregando>
  );
}
