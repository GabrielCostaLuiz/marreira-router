// Esqueleto da Saúde: 4 leituras, a tabela de contas com a faixa de 24 h, latência + falhas e o cartão fixo do fim.
import { EsqueletoDeCabecalho, EsqueletoDeLeituras, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoSaude() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.saude} />
      <EsqueletoDeLeituras leituras={[
          { rotulo: 'Circuito fechado', meta: 'contas com tráfego normal' },
          { rotulo: 'Meio-aberto', meta: 'a próxima requisição testa a conta' },
          { rotulo: 'Aberto', meta: 'fora da rota' },
          { rotulo: 'Em espera', meta: 'aguardando a cota renovar' },
        ]} />
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Contas nas últimas 24 horas</h2>
            <p>Cada bloco é meia hora, pelas tentativas reais. Passe o mouse para ver o horário.</p>
          </div>
        </div>
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--health"
            linhas={4}
            colunas={['Conta', 'Circuito', 'Últimas 24 h', { rotulo: 'p50 / p95', num: true }, { rotulo: 'Sucesso', num: true }, { rotulo: '', acoes: true }]}
            celula={(c) =>
              c === 0 ? (
                <span className="cell-main">
                  <Osso largura="13ch" />
                  <Osso largura="8ch" />
                </span>
              ) : c === 2 ? (
                <Osso bloco altura={22} />
              ) : c === 5 ? (
                <span />
              ) : null
            }
          />
        </div>
      </section>
      <div className="grid-main-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Latência · 24 h</h2>
              <p>Mediana e p95 por hora, das tentativas que deram certo.</p>
            </div>
          </div>
          <div className="card__body stack-4">
            <Osso bloco altura={234} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Últimas falhas</h2>
              <p>Tentativas que não deram certo nas últimas 24 h.</p>
            </div>
          </div>
          <div className="card__body">
            <EsqueletoDeLinhas quantidade={5} />
          </div>
        </section>
      </div>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Como o roteador reage a falhas</h2>
          </div>
        </div>
        <div className="card__body">
          <EsqueletoDeLinhas quantidade={7} />
        </div>
      </section>
    </TelaCarregando>
  );
}
