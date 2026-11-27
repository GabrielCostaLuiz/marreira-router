// Esqueleto do detalhe do provedor: cabeçalho com selo, a tabela de contas (8 colunas) e os três cartões de ajustes.
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { NOTA_DO_ACRESCENTAR } from './textos';

const DUAS_LINHAS = (
  <span className="cell-main">
    <Osso largura="9ch" />
    <Osso largura="13ch" />
  </span>
);

export default function CarregandoProvedor() {
  return (
    <TelaCarregando>
      <header className="page-head">
        <div className="row">
          <Osso largura={48} altura={48} redondo />
          <div className="page-head__text">
            <span className="eyebrow t-label">
              <Osso largura="20ch" />
            </span>
            <h1>
              <Osso largura="9ch" />
            </h1>
            <p>
              <Osso largura="72ch" />
              <br />
              <Osso largura="36ch" />
            </p>
          </div>
        </div>
        <div className="page-head__actions">
          <EsqueletoDeBotao largura={142} />
          <EsqueletoDeBotao largura={171} />
        </div>
      </header>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Contas</h2>
            <p>
              <Osso largura="min(58ch, 90%)" />
            </p>
          </div>
        </div>
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--accounts"
            linhas={3}
            colunas={['Conta', 'Plano e estado', 'Cotas', 'Prioridade', { rotulo: 'Latência', num: true }, { rotulo: '24 h', num: true }, 'Último uso', { rotulo: '', acoes: true }]}
            celula={(c) =>
              c === 0 || c === 1 || c === 4 || c === 5 ? (
                DUAS_LINHAS
              ) : c === 2 ? (
                <span className="meter">
                  <Osso largura="60%" />
                  <Osso bloco altura={8} />
                </span>
              ) : null
            }
          />
        </div>
      </section>
      <div className="grid-3 provider-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Como escolher a conta</h2>
              <p>
                <Osso largura="80%" />
              </p>
            </div>
          </div>
          <div className="card__body">
            <EsqueletoDeCampos campos={[{ rotulo: 'Estratégia', dica: 2 }]} />
            <EsqueletoDeLinhas quantidade={4} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Modelos servidos</h2>
              <p>
                <Osso largura="70%" />
              </p>
            </div>
            <EsqueletoDeBotao largura={102} pequeno />
          </div>
          <div className="card__body">
            <EsqueletoDeLinhas quantidade={5} />
            <div className="stack-2">
              <div className="row row-wrap row-end">
                <div className="field campo-largo">
                  <span className="field__label">Acrescentar modelo</span>
                  <span className="sk-campo" aria-hidden="true" />
                </div>
                <EsqueletoDeBotao largura={108} />
                <EsqueletoDeBotao largura={148} />
              </div>
              <p className="t-xs t-faint">{NOTA_DO_ACRESCENTAR}</p>
            </div>
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Resiliência</h2>
              <p>Quando desistir de uma conta e passar para a próxima.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form-grid">
              <EsqueletoDeCampos campos={[{ rotulo: 'Tempo limite (s)', dica: 1 }, { rotulo: 'Novas tentativas', dica: 3 }]} />
            </div>
          </div>
        </section>
      </div>
    </TelaCarregando>
  );
}
