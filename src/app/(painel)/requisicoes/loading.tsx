// Esqueleto de Requisições: filtros com as opções de verdade e a tabela com as 9 colunas da página.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeSeg, EsqueletoDeTabela, Osso, OssoDeSelo, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';

const DUAS_LINHAS = (
  <span className="cell-main">
    <Osso largura="10ch" />
    <Osso largura="14ch" />
  </span>
);

export default async function CarregandoRequisicoes() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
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
        <EsqueletoDeSeg opcoes={['Todas', 'Sucesso', 'Com desvio', 'Bloqueadas', 'Falharam']} />
        <span className="select sk-campo" />
        <span className="select sk-campo" />
      </div>
      <section className="card">
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--requests"
            linhas={10}
            colunas={['Hora', 'Cliente', 'Pedido', 'Rota final', { rotulo: 'Tentativas', num: true }, { rotulo: 'Tokens', num: true }, { rotulo: 'Custo', num: true }, { rotulo: 'Latência', num: true }, 'Status']}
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
