// Esqueleto de Requisições: filtros com as opções de verdade e a tabela com as 9 colunas da página.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeSeg, EsqueletoDeTabela, Osso, OssoDeSelo, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasRequisicoes } from '@/i18n/requisicoes';
import { textosDe } from '@/i18n/servidor';

const DUAS_LINHAS = (
  <span className="cell-main">
    <Osso largura="10ch" />
    <Osso largura="14ch" />
  </span>
);

export default async function CarregandoRequisicoes() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasRequisicoes)]);
  const { status } = t.filtros;
  const c = t.colunas;
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho
        {...cabecalhos.requisicoes}
        acoes={
          <>
            <Osso largura={96} altura={24} redondo />
            <EsqueletoDeBotao largura={156} />
          </>
        }
      />
      <div className="filters" aria-hidden="true">
        <span className="input-affix grow">
          <span className="sk-campo sk-campo--pilula" />
        </span>
        <EsqueletoDeSeg opcoes={[status.todas, status.sucesso, status.desvio, status.bloqueadas, status.falharam]} />
        <span className="select sk-campo" />
        <span className="select sk-campo" />
      </div>
      <section className="card">
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--requests"
            linhas={10}
            colunas={[c.hora, c.cliente, c.pedido, c.rotaFinal, { rotulo: c.tentativas, num: true }, { rotulo: c.tokens, num: true }, { rotulo: c.custo, num: true }, { rotulo: c.latencia, num: true }, c.status]}
            celula={(c) => (c === 1 || c === 3 ? DUAS_LINHAS : c === 8 ? <OssoDeSelo /> : null)}
          />
        </div>
        <div className="card__foot">
          <Osso largura="min(40ch, 80%)" />
        </div>
      </section>
    </TelaCarregando>
  );
}
