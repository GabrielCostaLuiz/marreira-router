import type { Metadata } from 'next';
import Link from 'next/link';
import { BarrasHorizontais, Faisca } from '@/components/graficos';
import { Icone, type NomeDoIcone } from '@/components/icone';
import { MapaDeRotas } from '@/components/mapa-de-rotas';
import { CabecalhoDaPagina, Lampada, Medidor, Selo, SeloDeStatus, Vazio } from '@/components/pecas';
import { dec, dinheiro, ms, noFuso, num, pct, plural, tokens } from '@/lib/formato';
import { ehBloqueioDaPolitica, ESTADO_DA_CONTA, motivoLegivel } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoMapa } from '@/server/painel/mapa-de-rotas';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { PERIODOS, periodoDaUrl, resumoDaVisaoGeral, type Periodo } from '@/server/painel/visao-geral';

export const metadata: Metadata = { title: 'Visão geral' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ICONE_DA_ATENCAO: Record<string, [NomeDoIcone, string]> = { stop: ['alert', 'stop'], hold: ['clock', 'hold'], caution: ['gauge', 'caution'], info: ['wallet', 'info'] };

function Leitura({ icone, rotulo, valor, meta, faisca }: { icone: NomeDoIcone; rotulo: string; valor: React.ReactNode; meta: React.ReactNode; faisca?: React.ReactNode }) {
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

export default async function VisaoGeral({ searchParams }: Props) {
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const periodo: Periodo = periodoDaUrl((await searchParams).periodo);
  const [r, mapa] = await Promise.all([resumoDaVisaoGeral(periodo, agora), dadosDoMapa(agora)]);
  const datas = noFuso(r.fuso);
  const verRequisicoes = pode(usuario.papel, 'requisicoes.ver');

  const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', hourCycle: 'h23', timeZone: r.fuso }).format(agora));
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: r.fuso }).format(agora);
  const primeiroNome = usuario.nome.split(/\s+/)[0];
  const nomeDoPeriodo = periodo === '1h' ? 'na última hora' : periodo === '24h' ? 'nas últimas 24 horas' : 'nos últimos 7 dias';
  const rotuloDoBalde = (i: number, valor: string) => `${datas.diaHora(r.inicioMs + i * r.passoMs)} · ${valor}`;
  const variacao = r.totalAnterior ? ((r.total - r.totalAnterior) / r.totalAnterior) * 100 : null;
  const sobra = r.equivalente - r.custo;

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo={dia.charAt(0).toUpperCase() + dia.slice(1)}
        titulo={`${saudacao}, ${primeiroNome}.`}
        descricao={
          <>
            O roteador atendeu {num(r.total)} {r.total === 1 ? 'pedido' : 'pedidos'} {nomeDoPeriodo}
            {r.sucesso !== null ? `, ${dec(r.sucesso)}% com sucesso` : ''}. {r.atencao.length ? `${plural(r.atencao.length, 'coisa pede', 'coisas pedem')} você agora.` : 'Nada pede você agora.'}
          </>
        }
        acoes={
          <nav className="seg" aria-label="Período">
            {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
              <Link key={p} href={p === '24h' ? '/' : `/?periodo=${p}`} aria-current={p === periodo ? 'page' : undefined}>
                {PERIODOS[p].rotulo}
              </Link>
            ))}
          </nav>
        }
      />

      <section className="readouts" aria-label={`Indicadores ${nomeDoPeriodo}`}>
        <Leitura
          icone="activity"
          rotulo={`Requisições · ${PERIODOS[periodo].rotulo}`}
          valor={num(r.total)}
          meta={variacao === null ? 'sem período anterior para comparar' : <><span className={variacao >= 0 ? 't-go' : 't-stop'}>{variacao >= 0 ? '▲' : '▼'} {pct(Math.abs(variacao))}</span> vs. o período anterior</>}
          faisca={<Faisca valores={r.series.requisicoes} rotulos={r.series.requisicoes.map((v, i) => rotuloDoBalde(i, `${num(v)} req`))} descricao={`Requisições por intervalo ${nomeDoPeriodo}`} />}
        />
        <Leitura
          icone="check"
          rotulo="Entregues com sucesso"
          valor={r.sucesso === null ? '—' : <>{dec(r.sucesso)}<small>%</small></>}
          meta={`${plural(r.desvios, 'falha absorvida', 'falhas absorvidas')} por desvio${r.bloqueadas ? ` · ${num(r.bloqueadas)} bloqueada(s) pela política` : ''}`}
          faisca={<Faisca cor="var(--go)" valores={r.series.sucesso} rotulos={r.series.sucesso.map((v, i) => rotuloDoBalde(i, `${dec(v)}% com sucesso`))} descricao="Taxa de sucesso por intervalo" />}
        />
        <Leitura
          icone="clock"
          rotulo="Latência p95"
          valor={r.p95 === null ? '—' : ms(r.p95)}
          meta={r.primeiroToken === null ? 'sem primeiro token medido' : `primeiro token em ${ms(r.primeiroToken)} (mediana)`}
          faisca={<Faisca cor="var(--info)" valores={r.series.p95} rotulos={r.series.p95.map((v, i) => rotuloDoBalde(i, v ? `p95 ${ms(v)}` : 'sem requisições'))} descricao="Latência p95 por intervalo" />}
        />
        <Leitura
          icone="zap"
          rotulo={`Tokens · ${PERIODOS[periodo].rotulo}`}
          valor={tokens(r.tokens)}
          meta={r.cachePct === null ? 'sem uso relatado' : `${pct(r.cachePct)} da entrada veio do cache de prompt`}
          faisca={<Faisca valores={r.series.tokens} rotulos={r.series.tokens.map((v, i) => rotuloDoBalde(i, `${tokens(v)} tokens`))} descricao="Tokens por intervalo" />}
        />
        <Leitura
          icone="dollar"
          rotulo={`Custo variável · ${PERIODOS[periodo].rotulo}`}
          valor={dinheiro(r.custo)}
          meta={`${dinheiro(r.equivalente)} se fosse tudo por API`}
          faisca={<Faisca cor="var(--caution)" valores={r.series.custo} rotulos={r.series.custo.map((v, i) => rotuloDoBalde(i, dinheiro(v)))} descricao="Custo variável por intervalo" />}
        />
        <Leitura
          icone="plug"
          rotulo="Contas conectadas"
          valor={num(r.contas.total)}
          meta={`${r.contas.contagem.ok ?? 0} ativas · ${r.contas.contagem.cooldown ?? 0} em espera · ${r.contas.contagem.error ?? 0} com erro`}
        />
      </section>

      <div className="grid-main-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>O que pede você agora</h2>
              <p>{r.atencao.length ? 'Resolva daqui mesmo; o resto o roteador já contornou sozinho.' : 'Nenhuma conta com erro, em espera ou perto do limite.'}</p>
            </div>
          </div>
          <div className="card__body">
            {r.atencao.length ? (
              <ul className="todo">
                {r.atencao.slice(0, 6).map((a, i) => {
                  const [icone, tom] = ICONE_DA_ATENCAO[a.lamp] ?? ICONE_DA_ATENCAO.info!;
                  return (
                    <li key={i}>
                      <span className={`todo__icon todo__icon--${tom}`}>
                        <Icone nome={icone} />
                      </span>
                      <div className="grow">
                        <strong>{a.titulo}</strong>
                        <p className="acc-err" title={a.texto}>
                          {a.texto}
                        </p>
                      </div>
                      <Link className="btn btn--sm btn--ghost" href={a.href}>
                        {a.acao}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Vazio icone="check" titulo="Tudo em ordem" texto="Quando algo precisar de você, aparece aqui." />
            )}
          </div>
        </section>
        <aside className="stack">
          <div className="section-head">
            <h2>Atalhos</h2>
          </div>
          <div className="shortcuts">
            {[
              { href: '/provedores', icone: 'plug' as const, titulo: 'Conectar uma conta', texto: 'Login da assinatura, chave de API ou servidor local', c: undefined },
              { href: '/chaves/nova', icone: 'key' as const, titulo: 'Criar uma chave', texto: 'Escolha quais contas ela usa', c: 'var(--info)' },
              { href: '/combos/novo', icone: 'workflow' as const, titulo: 'Montar um combo', texto: 'Ordem de modelos e contas', c: 'var(--hold)' },
              { href: '/simulador', icone: 'flask' as const, titulo: 'Testar uma rota', texto: 'Veja por onde o pedido iria', c: 'var(--go)' },
            ].map((x) => (
              <Link key={x.href} className="shortcut" href={x.href}>
                <span className="shortcut__icon" style={x.c ? ({ ['--c' as string]: x.c } as React.CSSProperties) : undefined}>
                  <Icone nome={x.icone} />
                </span>
                <span className="grow">
                  <strong>{x.titulo}</strong>
                  <span>{x.texto}</span>
                </span>
              </Link>
            ))}
          </div>
        </aside>
      </div>

      {mapa.contas.length ? (
        <section className="card routemap-card">
          <div className="card__head">
            <div className="card__title">
              <h2>Por onde o tráfego está indo</h2>
              <p>Linha colorida: usada nas últimas 24 horas. Passe o mouse num item para ver só a rota dele; clique para abrir.</p>
            </div>
            <div className="legend" aria-label="Legenda">
              {(['go', 'caution', 'hold', 'stop', 'off'] as const).map((l, i) => (
                <span key={l}>
                  <Lampada tipo={l} />
                  {['Ativa', 'Cota alta', 'Em espera', 'Com erro', 'Pausada'][i]}
                </span>
              ))}
            </div>
          </div>
          <div className="card__body routemap-wrap">
            <div id="routemap">
              <MapaDeRotas dados={mapa} />
            </div>
          </div>
          <div className="card__foot">
            <Icone nome="info" />
            <span>
              Cada conta aparece como <code>provedor@apelido</code>, o mesmo nome que uma chave usa para escolher contas: <code>cc/claude-opus-5-5@principal</code>.
            </span>
          </div>
        </section>
      ) : null}

      <div className="grid-2">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Cotas que acabam primeiro</h2>
              <p>Contas com mais uso na janela atual.</p>
            </div>
            <Link className="btn btn--ghost btn--sm" href="/provedores">
              Todas
              <Icone nome="chevron-right" />
            </Link>
          </div>
          <div className="card__body">
            {r.cotas.length ? (
              <ul className="quota-list">
                {r.cotas.map((c) => (
                  <li key={c.id}>
                    <Link className="quota-row" href={`/provedores/${c.provedorId}`}>
                      <Selo selo={seloDoProvedor({ id: c.provedorId, nome: c.provedorNome })} />
                      <span className="cell-main">
                        <strong className="t-mono">{c.ref}</strong>
                        <span>{[c.plano, ESTADO_DA_CONTA[c.status as keyof typeof ESTADO_DA_CONTA]?.rotulo].filter(Boolean).join(' · ')}</span>
                      </span>
                      <Medidor rotulo={c.cota!.rotulo} usado={c.cota!.usadoPct} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-sm t-faint">Nenhuma conta com cota por janela lida ainda.</p>
            )}
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Quanto o roteador poupou</h2>
              <p>Pelo preço de referência de cada modelo, {nomeDoPeriodo}.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="savings">
              <div>
                <span className="t-label">Se fosse tudo por API</span>
                <strong className="t-display">{dinheiro(r.equivalente)}</strong>
              </div>
              <div>
                <span className="t-label">Custo variável real</span>
                <strong className="t-display t-lamp">{dinheiro(r.custo)}</strong>
              </div>
            </div>
            <BarrasHorizontais itens={r.economia} formatar={dinheiro} cor="var(--series-3)" />
            <p className="t-xs t-faint">
              {sobra > 0 ? `${dinheiro(sobra)} que não saíram do bolso. ` : ''}Assinatura, conta grátis e modelo local contam como custo variável zero; o valor é o que custaria a mesma chamada por API.
            </p>
          </div>
        </section>
      </div>

      {verRequisicoes ? (
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Últimos pedidos</h2>
              <p>Com a rota que cada um tomou.</p>
            </div>
            <Link className="btn btn--ghost btn--sm" href="/requisicoes">
              Ver todos
              <Icone nome="chevron-right" />
            </Link>
          </div>
          {r.recentes.length ? (
            <div className="card__body card__body--flush table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Cliente</th>
                    <th>Pedido → rota</th>
                    <th>Status</th>
                    <th className="num">Latência</th>
                  </tr>
                </thead>
                <tbody>
                  {r.recentes.map((q) => (
                    <tr key={q.id} className="is-clickable">
                      <td className="t-mono t-nowrap">
                        <Link className="linha-link" href={urlDasRequisicoes({ id: q.id })} aria-label={`Abrir a requisição ${q.id}`}>
                          {datas.hora(q.em)}
                        </Link>
                      </td>
                      <td>{q.cliente}</td>
                      <td>
                        <span className="route-inline">
                          <span className="t-mono t-faint">{q.pedido}</span>
                          <Icone nome="chevron-right" />
                          {q.conta ? <span className="t-mono">{q.conta}</span> : <span className="t-stop" title={motivoLegivel(q.motivoDoBloqueio)}>{ehBloqueioDaPolitica(q.motivoDoBloqueio) ? 'bloqueada' : 'falhou'}</span>}
                          {q.tentativas > 1 ? <span className="badge badge--hold">{plural(q.tentativas - 1, 'desvio', 'desvios')}</span> : null}
                        </span>
                      </td>
                      <td>
                        <SeloDeStatus status={q.status} />
                      </td>
                      <td className="num">{ms(q.latenciaMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card__body">
              <Vazio icone="list" titulo="Nenhum pedido ainda" texto="Aponte um cliente para o /v1 com uma chave; os pedidos aparecem aqui." />
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
