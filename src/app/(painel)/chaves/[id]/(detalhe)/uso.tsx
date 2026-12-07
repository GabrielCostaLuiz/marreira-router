// Cartão "Uso no período" do detalhe da chave: o que ela consumiu no período escolhido (os mesmos botões de período da Visão
// geral), com as tabelas por modelo e por rota. As leituras de 24 h do topo da tela continuam como estão: são o teto e o ritmo.
import { LeiturasDoPeriodo, NotaDasEstatisticas, SemDadosNoPeriodo, TabelaDeEstatisticas, type QualLeitura } from '@/components/estatisticas';
import { EsqueletoDasLeiturasDoPeriodo } from '@/components/esqueleto-das-estatisticas';
import { EsqueletoDeSeg, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import { SeletorDePeriodo } from '@/components/seletor-de-periodo';
import { CorpoDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { textosDasChaves } from '@/i18n/chaves';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDe } from '@/i18n/servidor';
import { PERIODO_PADRAO, PERIODOS, type Periodo } from '@/lib/periodos';
import { estatisticas } from '@/server/painel/estatisticas';

const LEITURAS: QualLeitura[] = ['pedidos', 'sucesso', 'p95', 'tokens', 'custo'];

export async function EsqueletoDoCorpoDoUso({ periodo = PERIODO_PADRAO }: { periodo?: Periodo }) {
  const [est, t] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDasChaves)]);
  const c = est.tabela.colunas;
  return (
    <>
      <EsqueletoDasLeiturasDoPeriodo quais={LEITURAS} periodo={periodo} />
      <div className="stack-3">
        <h3 className="t-label">{t.detalhe.uso.porModelo}</h3>
        <EsqueletoDeTabela semEnvelope colunas={[c.modelo, { rotulo: c.pedidos, num: true }, { rotulo: c.sucesso, num: true }, { rotulo: c.tokens, num: true }, { rotulo: c.custo, num: true }, { rotulo: c.p95, num: true }]} linhas={3} />
      </div>
      <div className="stack-3">
        <h3 className="t-label">{t.detalhe.uso.porRota}</h3>
        <EsqueletoDeTabela semEnvelope colunas={[c.rota, { rotulo: c.pedidos, num: true }, { rotulo: c.sucesso, num: true }, { rotulo: c.tokens, num: true }, { rotulo: c.p95, num: true }]} linhas={2} />
      </div>
    </>
  );
}

/** O cartão inteiro como esqueleto (o `loading.tsx` da chave): título e botões de período de verdade, o resto em osso. */
export async function EsqueletoDoCartaoDeUso() {
  const [est, t] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDasChaves)]);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.detalhe.uso.titulo}</h2>
          <p>
            <Osso largura="min(40ch, 90%)" />
          </p>
        </div>
        <EsqueletoDeSeg opcoes={PERIODOS.map((p) => est.periodos[p].rotulo)} ativa={PERIODOS.indexOf(PERIODO_PADRAO)} />
      </div>
      <div className="card__body stack-6">
        <EsqueletoDoCorpoDoUso />
      </div>
    </section>
  );
}

export async function CartaoDeUso({ id, nome, periodo, agora }: { id: string; nome: string; periodo: Periodo; agora: number }) {
  const [est, t, e] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDasChaves), estatisticas(periodo, { tipo: 'chave', id }, { agora, detalhes: ['modelo', 'rota'] })]);
  return (
    <TrocaNaUrl ativo={periodo}>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.detalhe.uso.titulo}</h2>
            <p>{t.detalhe.uso.texto(nome, est.periodos[periodo].nome)}</p>
          </div>
          <SeletorDePeriodo base={`/chaves/${encodeURIComponent(id)}`} textos={est} />
        </div>
        <div className="card__body stack-6">
          <CorpoDaTroca esqueletos={Object.fromEntries(PERIODOS.map((p) => [p, <EsqueletoDoCorpoDoUso key={p} periodo={p} />]))}>
            {e.total === 0 ? (
              <SemDadosNoPeriodo />
            ) : (
              <>
                <LeiturasDoPeriodo e={e} quais={LEITURAS} />
                <NotaDasEstatisticas e={e} />
                <div className="stack-3">
                  <h3 className="t-label">{t.detalhe.uso.porModelo}</h3>
                  <TabelaDeEstatisticas primeira="modelo" linhas={e.detalhes.modelo ?? []} colunas={['pedidos', 'sucesso', 'tokens', 'custo', 'p95']} aproximado={e.p95Aproximado} />
                </div>
                <div className="stack-3">
                  <h3 className="t-label">{t.detalhe.uso.porRota}</h3>
                  <TabelaDeEstatisticas primeira="rota" linhas={e.detalhes.rota ?? []} colunas={['pedidos', 'sucesso', 'tokens', 'p95']} aproximado={e.p95Aproximado} />
                </div>
              </>
            )}
          </CorpoDaTroca>
        </div>
      </section>
    </TrocaNaUrl>
  );
}
