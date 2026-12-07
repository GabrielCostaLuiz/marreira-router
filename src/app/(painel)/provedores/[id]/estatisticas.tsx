// Cartão de estatísticas do provedor: o que ele processou no período escolhido. Leituras (pedidos, taxa de falha, tokens, custo,
// latência) com a faísca de cada uma, e as tabelas por conta e por modelo. Os números vêm de `estatisticas()` com o alvo
// `provedor`; a falha vale pela conta TENTADA (a que falhou), e o pedido, pela que serviu.
import { LeiturasDoPeriodo, NotaDasEstatisticas, SemDadosNoPeriodo, TabelaDeEstatisticas } from '@/components/estatisticas';
import { EsqueletoDeLeituras, EsqueletoDeSeg, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import { SeletorDePeriodo } from '@/components/seletor-de-periodo';
import { CorpoDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDosProvedores } from '@/i18n/provedores';
import { textosDe } from '@/i18n/servidor';
import { PERIODO_PADRAO, PERIODOS, type Periodo } from '@/lib/periodos';
import { estatisticas } from '@/server/painel/estatisticas';

type Conta = { id: string; alias: string };

/** O que muda com o período: leituras e tabelas. O esqueleto é o mesmo, com os mesmos rótulos. */
export async function EsqueletoDoCorpoDeEstatisticas() {
  const est = await textosDe(textosDasEstatisticas);
  const t = (await textosDe(textosDosProvedores)).detalhe.estatisticas;
  const c = est.tabela.colunas;
  return (
    <>
      <EsqueletoDeLeituras
        leituras={[
          { rotulo: est.leituras.requisicoes, icone: 'activity', spark: true },
          { rotulo: est.leituras.taxaDeFalha, icone: 'alert' },
          { rotulo: est.leituras.tokens, icone: 'zap', spark: true },
          { rotulo: est.leituras.custo, icone: 'dollar', spark: true },
          { rotulo: est.leituras.latencia, icone: 'clock', spark: true },
        ]}
      />
      <div className="stack-3">
        <h3 className="t-label">{t.porConta}</h3>
        <EsqueletoDeTabela semEnvelope colunas={[c.conta, { rotulo: c.pedidos, num: true }, { rotulo: c.falhas, num: true }, { rotulo: c.tokens, num: true }, { rotulo: c.p95, num: true }]} linhas={3} />
      </div>
      <div className="stack-3">
        <h3 className="t-label">{t.porModelo}</h3>
        <EsqueletoDeTabela semEnvelope colunas={[c.modelo, { rotulo: c.pedidos, num: true }, { rotulo: c.tokens, num: true }]} linhas={3} />
      </div>
    </>
  );
}

/** O cartão inteiro como esqueleto (o `loading.tsx` do provedor): título e botões de período de verdade, o resto em osso. */
export async function EsqueletoDoCartaoDeEstatisticas() {
  const [est, t] = await Promise.all([textosDe(textosDasEstatisticas), textosDe(textosDosProvedores)]);
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.detalhe.estatisticas.titulo}</h2>
          <p>
            <Osso largura="min(44ch, 90%)" />
          </p>
        </div>
        <EsqueletoDeSeg opcoes={PERIODOS.map((p) => est.periodos[p].rotulo)} ativa={PERIODOS.indexOf(PERIODO_PADRAO)} />
      </div>
      <div className="card__body stack-6">
        <EsqueletoDoCorpoDeEstatisticas />
      </div>
    </section>
  );
}

export async function CartaoDeEstatisticas({ id, nome, cobraPorUso, contas, periodo, agora }: { id: string; nome: string; cobraPorUso: boolean; contas: Conta[]; periodo: Periodo; agora: number }) {
  const [est, t, e] = await Promise.all([
    textosDe(textosDasEstatisticas),
    textosDe(textosDosProvedores),
    estatisticas(periodo, { tipo: 'provedor', id }, { agora, detalhes: ['conta', 'modelo'] }),
  ]);
  const ref = new Map(contas.map((c) => [c.id, `${id}@${c.alias}`]));
  const vazio = e.total === 0 && e.falhasDeTentativa === 0;
  return (
    <TrocaNaUrl ativo={periodo}>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.detalhe.estatisticas.titulo}</h2>
            <p>{t.detalhe.estatisticas.texto(nome, est.periodos[periodo].nome)}</p>
          </div>
          <SeletorDePeriodo base={`/provedores/${encodeURIComponent(id)}`} textos={est} />
        </div>
        <div className="card__body stack-6">
          <CorpoDaTroca esqueleto={<EsqueletoDoCorpoDeEstatisticas />}>
            {vazio ? (
              <SemDadosNoPeriodo />
            ) : (
              <>
                <LeiturasDoPeriodo e={e} quais={['pedidos', 'falha', 'tokens', 'custo', 'p95']} />
                <NotaDasEstatisticas e={e} />
                <div className="stack-3">
                  <h3 className="t-label">{t.detalhe.estatisticas.porConta}</h3>
                  <TabelaDeEstatisticas
                    primeira="conta"
                    linhas={e.detalhes.conta ?? []}
                    colunas={cobraPorUso ? ['pedidos', 'falhas', 'tokens', 'custo', 'p95'] : ['pedidos', 'falhas', 'tokens', 'p95']}
                    rotulo={(conta) => ref.get(conta) ?? conta}
                    aproximado={e.p95Aproximado}
                  />
                </div>
                <div className="stack-3">
                  <h3 className="t-label">{t.detalhe.estatisticas.porModelo}</h3>
                  <TabelaDeEstatisticas primeira="modelo" linhas={e.detalhes.modelo ?? []} colunas={cobraPorUso ? ['pedidos', 'tokens', 'custo'] : ['pedidos', 'tokens']} />
                </div>
              </>
            )}
          </CorpoDaTroca>
        </div>
      </section>
    </TrocaNaUrl>
  );
}
