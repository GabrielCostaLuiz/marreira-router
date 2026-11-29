// Esqueleto de Combos: os três tipos (fixos, de verdade) e a tabela com o trilho de estágios em cada linha.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { TiposDeCombo } from '../tipos';

export default async function CarregandoCombos() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.combos} acoes={<EsqueletoDeBotao largura={150} />} />
      <TiposDeCombo />
      <section className="card">
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            linhas={4}
            colunas={['Combo', 'Estágios', { rotulo: 'Req. 24 h', num: true }, { rotulo: 'Desvios', num: true }, 'Ativo', { rotulo: '', acoes: true }]}
            celula={(c) =>
              c === 0 ? (
                <span className="cell-main">
                  <Osso largura="11ch" />
                  <Osso largura="18ch" />
                </span>
              ) : c === 1 ? (
                <span className="row">
                  <Osso largura={140} altura={54} />
                  <Osso largura={140} altura={54} />
                </span>
              ) : c === 4 ? (
                <Osso largura={40} altura={24} redondo />
              ) : null
            }
          />
        </div>
      </section>
    </TelaCarregando>
  );
}
