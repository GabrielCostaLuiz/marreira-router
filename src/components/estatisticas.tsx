// As peças das estatísticas por período, as mesmas na Visão geral, no provedor, na tela Endpoint e na chave: as leituras com a
// faísca de cada uma, a tabela de detalhe (por conta, modelo ou rota) e a nota do que é aproximado ou incompleto. Quem chama
// entrega o resultado de `estatisticas()` (`src/server/painel/estatisticas.ts`); o texto vem do dicionário `estatisticas`.
import type { ReactNode } from 'react';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import type { Estatisticas, LinhaDeDetalhe } from '@/server/painel/estatisticas';
import { Faisca } from './graficos';
import { Icone, type NomeDoIcone } from './icone';
import { Vazio } from './pecas';

const UM_DIA = 86_400_000;

/** Uma leitura do painel: ícone e rótulo, o valor grande, a meta embaixo e a faísca opcional. */
export function LeituraComIcone({ icone, rotulo, valor, meta, faisca }: { icone: NomeDoIcone; rotulo: string; valor: ReactNode; meta: ReactNode; faisca?: ReactNode }) {
  return (
    <div className="readout">
      <span className="t-label">
        <Icone nome={icone} />
        {rotulo}
      </span>
      <span className="readout__value">{valor}</span>
      <span className="readout__meta">{meta}</span>
      {faisca ? <div className="readout__spark">{faisca}</div> : null}
    </div>
  );
}

export type QualLeitura = 'pedidos' | 'sucesso' | 'falha' | 'p95' | 'tokens' | 'custo';

/**
 * As leituras do período, na ordem em que `quais` pede. `filhos` entra depois delas, na mesma grade (a Visão geral põe ali o
 * cartão de contas). A série por hora escreve o dia e a hora no fuso da instância; a por dia escreve o dia do calendário
 * (a meia-noite UTC do dia, formatada em UTC, para o fuso da instância não puxar o dia para trás).
 */
export async function LeiturasDoPeriodo({ e, quais, filhos }: { e: Estatisticas; quais: QualLeitura[]; filhos?: ReactNode }) {
  const [t, formato] = await Promise.all([textosDe(textosDasEstatisticas), formatoDoPedido()]);
  const { dec, dinheiro, ms, noFuso, num, pct, plural, tokens } = formato;
  const nome = t.periodos[e.periodo].nome;
  const rotuloDoPeriodo = t.periodos[e.periodo].rotulo;
  const datas = noFuso(e.fuso);
  const emUtc = noFuso('UTC');
  const doPonto = (i: number) => {
    const inicio = e.inicioMs + i * e.passoMs;
    if (e.granularidade === 'hora') return datas.diaHora(inicio);
    return e.passoMs > UM_DIA ? `${emUtc.dia(inicio)}–${emUtc.dia(inicio + e.passoMs - UM_DIA)}` : emUtc.dia(inicio);
  };
  const rotulosDa = (valores: number[], texto: (v: number) => string) => valores.map((v, i) => `${doPonto(i)} · ${texto(v)}`);
  const variacao = e.totalAnterior ? ((e.total - e.totalAnterior) / e.totalAnterior) * 100 : null;
  // Falhas ÷ (falhas + pedidos servidos): o pedido servido é a última tentativa dele, a que deu certo (ou o erro que passou).
  const tentativas = e.falhasDeTentativa + e.total;

  const leituras: Record<QualLeitura, () => ReactNode> = {
    pedidos: () => (
      <LeituraComIcone
        key="pedidos"
        icone="activity"
        rotulo={`${t.leituras.requisicoes} · ${rotuloDoPeriodo}`}
        valor={num(e.total)}
        meta={
          variacao === null ? (
            t.leituras.semAnterior
          ) : (
            <>
              <span className={variacao >= 0 ? 't-go' : 't-stop'}>
                {variacao >= 0 ? '▲' : '▼'} {pct(Math.abs(variacao))}
              </span>{' '}
              {t.leituras.contraOAnterior}
            </>
          )
        }
        faisca={<Faisca valores={e.series.requisicoes} rotulos={rotulosDa(e.series.requisicoes, (v) => t.faisca.intervaloRequisicoes(num(v)))} descricao={t.faisca.requisicoes(nome)} />}
      />
    ),
    sucesso: () => (
      <LeituraComIcone
        key="sucesso"
        icone="check"
        rotulo={t.leituras.sucesso}
        valor={e.sucesso === null ? '—' : <>{dec(e.sucesso)}<small>%</small></>}
        meta={`${t.leituras.falhasAbsorvidas(plural(e.desvios, ...t.plural.falhaAbsorvida))}${e.bloqueadas ? ` · ${t.leituras.bloqueadas(e.bloqueadas, num(e.bloqueadas))}` : ''}`}
        faisca={<Faisca cor="var(--go)" valores={e.series.sucesso} rotulos={rotulosDa(e.series.sucesso, (v) => t.faisca.intervaloSucesso(dec(v)))} descricao={t.faisca.sucesso} />}
      />
    ),
    falha: () => (
      <LeituraComIcone
        key="falha"
        icone="alert"
        rotulo={t.leituras.taxaDeFalha}
        valor={tentativas ? <>{dec((e.falhasDeTentativa / tentativas) * 100)}<small>%</small></> : '—'}
        meta={tentativas ? t.leituras.falhasEDesvios(plural(e.falhasDeTentativa, ...t.plural.tentativaComFalha), plural(e.desvios, ...t.plural.desvio)) : t.leituras.semTentativas}
      />
    ),
    p95: () => (
      <LeituraComIcone
        key="p95"
        icone="clock"
        rotulo={t.leituras.latencia}
        valor={e.p95 === null ? '—' : `${e.p95Aproximado ? '≈ ' : ''}${ms(e.p95)}`}
        meta={e.primeiroToken === null ? t.leituras.semPrimeiroToken : (e.primeiroTokenTipo === 'media' ? t.leituras.primeiroTokenMedio : t.leituras.primeiroToken)(ms(e.primeiroToken))}
        faisca={<Faisca cor="var(--info)" valores={e.series.p95} rotulos={rotulosDa(e.series.p95, (v) => (v ? t.faisca.intervaloP95(ms(v)) : t.faisca.intervaloSemRequisicoes))} descricao={t.faisca.p95} />}
      />
    ),
    tokens: () => (
      <LeituraComIcone
        key="tokens"
        icone="zap"
        rotulo={`${t.leituras.tokens} · ${rotuloDoPeriodo}`}
        valor={tokens(e.tokens)}
        meta={e.entrada ? t.leituras.doCache(pct((e.cache / e.entrada) * 100)) : t.leituras.semUso}
        faisca={<Faisca valores={e.series.tokens} rotulos={rotulosDa(e.series.tokens, (v) => t.faisca.intervaloTokens(tokens(v)))} descricao={t.faisca.tokens} />}
      />
    ),
    custo: () => (
      <LeituraComIcone
        key="custo"
        icone="dollar"
        rotulo={`${t.leituras.custo} · ${rotuloDoPeriodo}`}
        valor={dinheiro(e.custo)}
        meta={t.leituras.seFosseApi(dinheiro(e.equivalente))}
        faisca={<Faisca cor="var(--caution)" valores={e.series.custo} rotulos={rotulosDa(e.series.custo, (v) => dinheiro(v))} descricao={t.faisca.custo} />}
      />
    ),
  };

  return (
    <section className="readouts" aria-label={t.indicadores(nome)}>
      {quais.map((q) => leituras[q]())}
      {filhos}
    </section>
  );
}

export type ColunaDeDetalhe = 'pedidos' | 'sucesso' | 'falhas' | 'tokens' | 'custo' | 'p95';

/**
 * A tabela de detalhe de um alvo: uma linha por conta, modelo ou rota. `primeira` diz o que a linha é (a coluna de
 * identificação); `rotulo` troca o id por algo legível (o `provedor@apelido` da conta). `aproximado` marca o p95 com "≈".
 */
export async function TabelaDeEstatisticas({
  linhas,
  primeira,
  colunas,
  rotulo,
  aproximado,
}: {
  linhas: LinhaDeDetalhe[];
  primeira: 'conta' | 'modelo' | 'rota';
  colunas: ColunaDeDetalhe[];
  rotulo?: (id: string) => ReactNode;
  aproximado?: boolean;
}) {
  const [t, { dec, dinheiro, ms, num, tokens }] = await Promise.all([textosDe(textosDasEstatisticas), formatoDoPedido()]);
  const celula: Record<ColunaDeDetalhe, (l: LinhaDeDetalhe) => ReactNode> = {
    pedidos: (l) => num(l.pedidos),
    sucesso: (l) => (l.sucesso === null ? '—' : `${dec(l.sucesso)}%`),
    falhas: (l) => num(l.falhasDeTentativa),
    tokens: (l) => tokens(l.tokens),
    custo: (l) => dinheiro(l.custo),
    p95: (l) => (l.p95 === null ? '—' : `${aproximado ? '≈ ' : ''}${ms(l.p95)}`),
  };
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{t.tabela.colunas[primeira]}</th>
            {colunas.map((c) => (
              <th key={c} className="num" title={c === 'falhas' ? t.tabela.falhasDica : undefined}>
                {t.tabela.colunas[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id}>
              <td className="t-mono">{rotulo ? rotulo(l.id) : l.id}</td>
              {colunas.map((c) => (
                <td key={c} className="num">
                  {celula[c](l)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** O estado vazio de um cartão de estatística. */
export async function SemDadosNoPeriodo() {
  const t = await textosDe(textosDasEstatisticas);
  return <Vazio icone="list" titulo={t.tabela.vazio.titulo} texto={t.tabela.vazio.texto} />;
}

/** A nota do que o período tem de aproximado ou incompleto (p95 por faixas; dias sem registro detalhado). Nada a dizer = nada. */
export async function NotaDasEstatisticas({ e }: { e: Estatisticas }) {
  if (!e.semDetalhe && !e.exatoDesde && !e.p95Aproximado) return null;
  const [t, { noFuso }] = await Promise.all([textosDe(textosDasEstatisticas), formatoDoPedido()]);
  const partes = [e.semDetalhe ? t.semDetalhe : e.exatoDesde ? t.exatoDesde(noFuso('UTC').dia(Date.parse(`${e.exatoDesde}T00:00:00Z`))) : null, e.p95Aproximado ? t.p95Aproximado : null];
  return <p className="t-xs t-faint">{partes.filter(Boolean).join(' ')}</p>;
}
