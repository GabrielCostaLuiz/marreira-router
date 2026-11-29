// Esqueleto de Pools: o aviso fixo e a grade de cartões (trilho de contas + estratégia, saúde e quem usa).
import { EsqueletoDeBotao, EsqueletoDeCabecalho, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ExplicacaoDoPool } from './explicacao';

function CartaoDePool() {
  return (
    <div className="card pool-card">
      <div className="card__head">
        <div className="card__title">
          <h3>
            <Osso largura="12ch" />
          </h3>
          <p>
            <Osso largura="26ch" />
          </p>
        </div>
      </div>
      <div className="card__body">
        <div className="row row-wrap">
          {[0, 1, 2].map((i) => (
            <Osso key={i} largura={132} altura={46} redondo />
          ))}
        </div>
        <dl className="kv kv--compact">
          {['Estratégia', 'Saúde', 'Usado por'].map((r) => (
            <div key={r} className="kv-par">
              <dt>{r}</dt>
              <dd>
                <Osso largura="60%" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export default async function CarregandoPools() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.pools} acoes={<EsqueletoDeBotao largura={133} />} />
      <ExplicacaoDoPool />
      <div className="grid-2">
        <CartaoDePool />
        <CartaoDePool />
      </div>
    </TelaCarregando>
  );
}
