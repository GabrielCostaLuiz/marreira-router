// Esqueleto da Saúde: 4 leituras, a tabela de contas com a faixa de 24 h, latência + falhas e o cartão fixo do fim.
import { EsqueletoDeCabecalho, EsqueletoDeLeituras, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDaSaude } from '@/i18n/saude';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoSaude() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDaSaude)]);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.saude} />
      <EsqueletoDeLeituras leituras={[t.leituras.fechado, t.leituras.meioAberto, t.leituras.aberto, t.leituras.emEspera]} />
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.contas.titulo}</h2>
            <p>{t.contas.texto}</p>
          </div>
        </div>
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--health"
            linhas={4}
            colunas={[t.contas.colunas.conta, t.contas.colunas.circuito, t.contas.colunas.ultimas24h, { rotulo: 'p50 / p95', num: true }, { rotulo: t.contas.colunas.sucesso, num: true }, { rotulo: '', acoes: true }]}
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
              <h2>{t.latencia.titulo}</h2>
              <p>{t.latencia.texto}</p>
            </div>
          </div>
          <div className="card__body stack-4">
            <Osso bloco altura={234} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.falhas.titulo}</h2>
              <p>{t.falhas.texto}</p>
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
            <h2>{t.reacao.titulo}</h2>
          </div>
        </div>
        <div className="card__body">
          <EsqueletoDeLinhas quantidade={7} />
        </div>
      </section>
    </TelaCarregando>
  );
}
