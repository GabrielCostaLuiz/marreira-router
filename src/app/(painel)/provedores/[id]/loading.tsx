// Esqueleto do detalhe do provedor: cabeçalho com selo, a tabela de contas (8 colunas) e os quatro cartões de ajustes.
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeLinhas, EsqueletoDeTabela, Osso, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoDaPoliticaDeCompressao } from '@/components/esqueleto-da-politica-de-compressao';
import { textosDasContas } from '@/i18n/contas';
import { textosDosProvedores } from '@/i18n/provedores';
import { textosDe } from '@/i18n/servidor';
import { EsqueletoDoCartaoDeEstatisticas } from './estatisticas';

const DUAS_LINHAS = (
  <span className="cell-main">
    <Osso largura="9ch" />
    <Osso largura="13ch" />
  </span>
);

export default async function CarregandoProvedor() {
  const [t, { tabela }] = await Promise.all([textosDe(textosDosProvedores), textosDe(textosDasContas)]);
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
            <h2>{t.detalhe.contas.titulo}</h2>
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
            colunas={[tabela.conta, tabela.planoEEstado, tabela.cotas, tabela.prioridade, { rotulo: tabela.latencia, num: true }, { rotulo: tabela.ultimas24h, num: true }, tabela.ultimoUso, { rotulo: '', acoes: true }]}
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
      <EsqueletoDoCartaoDeEstatisticas />
      <div className="grid-3 provider-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.ajustes.escolha.titulo}</h2>
              <p>
                <Osso largura="80%" />
              </p>
            </div>
          </div>
          <div className="card__body">
            <EsqueletoDeCampos campos={[{ rotulo: t.ajustes.escolha.estrategia, dica: 2 }]} />
            <EsqueletoDeLinhas quantidade={4} />
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.ajustes.modelos.titulo}</h2>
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
                  <span className="field__label">{t.ajustes.modelos.acrescentarModelo}</span>
                  <span className="sk-campo" aria-hidden="true" />
                </div>
                <EsqueletoDeBotao largura={108} />
                <EsqueletoDeBotao largura={148} />
              </div>
              <p className="t-xs t-faint">{t.ajustes.modelos.nota}</p>
            </div>
          </div>
        </section>
        <div className="stack">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.ajustes.resiliencia.titulo}</h2>
                <p>{t.ajustes.resiliencia.texto}</p>
              </div>
            </div>
            <div className="card__body">
              <div className="form-grid">
                <EsqueletoDeCampos campos={[{ rotulo: t.ajustes.resiliencia.tempoLimite, dica: 1 }, { rotulo: t.ajustes.resiliencia.tentativas, dica: 3 }]} />
              </div>
            </div>
          </section>
          <EsqueletoDaPoliticaDeCompressao nivel="provedor" />
        </div>
      </div>
    </TelaCarregando>
  );
}
