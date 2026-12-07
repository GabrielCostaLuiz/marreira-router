import Link from 'next/link';
import { LeituraComIcone, LeiturasDoPeriodo, NotaDasEstatisticas } from '@/components/estatisticas';
import { BarrasHorizontais } from '@/components/graficos';
import { Icone, type NomeDoIcone } from '@/components/icone';
import { MapaDeRotas } from '@/components/mapa-de-rotas';
import { CabecalhoDaPagina, Medidor, Selo, SeloDeStatus, Vazio } from '@/components/pecas';
import { SeletorDePeriodo } from '@/components/seletor-de-periodo';
import { CorpoDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { LOCALE } from '@/i18n/idioma';
import { textosDoInicio } from '@/i18n/inicio';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { PERIODOS, periodoDaUrl, type Periodo } from '@/lib/periodos';
import { ehBloqueioDaPolitica } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoMapa } from '@/server/painel/mapa-de-rotas';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { resumoDaVisaoGeral } from '@/server/painel/visao-geral';
import { Atalhos } from './atalhos';
import { EsqueletoDoCorpoDaVisaoGeral } from './esqueleto-da-visao-geral';
import { CartaoDoMapa } from './mapa-cartao';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('overview');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ICONE_DA_ATENCAO: Record<string, [NomeDoIcone, string]> = { stop: ['alert', 'stop'], hold: ['clock', 'hold'], caution: ['gauge', 'caution'], info: ['wallet', 'info'] };

export default async function VisaoGeral({ searchParams }: Props) {
  const [t, est, formato, rotulos] = await Promise.all([textosDe(textosDoInicio), textosDe(textosDasEstatisticas), formatoDoPedido(), rotulosDoPedido()]);
  const { dec, dinheiro, ms, noFuso, num, pct, plural, tokens } = formato;
  const { ESTADO_DA_CONTA, motivoLegivel } = rotulos;
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const periodo: Periodo = periodoDaUrl((await searchParams).periodo);
  const [r, mapa] = await Promise.all([resumoDaVisaoGeral(periodo, agora), dadosDoMapa(agora)]);
  const datas = noFuso(r.fuso);
  const verRequisicoes = pode(usuario.papel, 'requisicoes.ver');

  const local = LOCALE[formato.idioma];
  const hora = Number(new Intl.DateTimeFormat(local, { hour: '2-digit', hourCycle: 'h23', timeZone: r.fuso }).format(agora));
  const parteDoDia = hora < 12 ? 'manha' : hora < 18 ? 'tarde' : 'noite';
  const dia = new Intl.DateTimeFormat(local, { weekday: 'long', day: 'numeric', month: 'long', timeZone: r.fuso }).format(agora);
  const primeiroNome = usuario.nome.split(/\s+/)[0] ?? '';
  const nomeDoPeriodo = est.periodos[periodo].nome;
  const sobra = r.equivalente - r.custo;

  return (
    <div className="stack-6">
      <TrocaNaUrl ativo={periodo}>
        <CabecalhoDaPagina
          sobretitulo={dia.charAt(0).toUpperCase() + dia.slice(1)}
          titulo={t.saudacao[parteDoDia](primeiroNome)}
          descricao={
            <>
              {t.descricao.atendeu(plural(r.total, ...est.plural.pedido), nomeDoPeriodo, r.sucesso === null ? null : dec(r.sucesso))}{' '}
              {r.atencao.length ? t.descricao.pedem(plural(r.atencao.length, ...t.plural.coisaPede)) : t.descricao.nada}
            </>
          }
          acoes={
            <SeletorDePeriodo base="/" textos={est} />
          }
        />
        <CorpoDaTroca esqueletos={Object.fromEntries(PERIODOS.map((p) => [p, <EsqueletoDoCorpoDaVisaoGeral key={p} periodo={p} />]))}>

          <LeiturasDoPeriodo
            e={r.estatisticas}
            quais={['pedidos', 'sucesso', 'p95', 'tokens', 'custo']}
            filhos={
              <LeituraComIcone
                icone="plug"
                rotulo={t.leituras.contas}
                valor={num(r.contas.total)}
                meta={[t.leituras.ativas(r.contas.contagem.ok ?? 0), t.leituras.emEspera(r.contas.contagem.cooldown ?? 0), t.leituras.comErro(r.contas.contagem.error ?? 0)].join(' · ')}
              />
            }
          />
          <NotaDasEstatisticas e={r.estatisticas} />

          <div className="grid-main-side">
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.atencao.titulo}</h2>
                  <p>{r.atencao.length ? t.atencao.comItens : t.atencao.semItens}</p>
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
                  <Vazio icone="check" titulo={t.atencao.vazio.titulo} texto={t.atencao.vazio.texto} />
                )}
              </div>
            </section>
            <Atalhos />
          </div>

          {mapa.contas.length ? (
            <CartaoDoMapa>
              <MapaDeRotas dados={mapa} />
            </CartaoDoMapa>
          ) : null}

          <div className="grid-2">
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.cotas.titulo}</h2>
                  <p>{t.cotas.texto}</p>
                </div>
                <Link className="btn btn--ghost btn--sm" href="/provedores">
                  {t.cotas.todas}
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
                          <Medidor rotulo={rotulos.janelaDeCota(c.cota!.rotulo)} usado={c.cota!.usadoPct} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="t-sm t-faint">{t.cotas.vazio}</p>
                )}
              </div>
            </section>
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.poupou.titulo}</h2>
                  <p>{t.poupou.texto(nomeDoPeriodo)}</p>
                </div>
              </div>
              <div className="card__body">
                <div className="savings">
                  <div>
                    <span className="t-label">{t.poupou.seFosseApi}</span>
                    <strong className="t-display">{dinheiro(r.equivalente)}</strong>
                  </div>
                  <div>
                    <span className="t-label">{t.poupou.custoReal}</span>
                    <strong className="t-display t-lamp">{dinheiro(r.custo)}</strong>
                  </div>
                </div>
                <BarrasHorizontais itens={r.economia.map((e) => ({ rotulo: t.poupou.fontes[e.fonte], valor: e.valor }))} formatar={dinheiro} cor="var(--series-3)" />
                {r.compressor.poupados || r.compressor.observados ? (
                  <dl className="kv">
                    <dt>{t.poupou.compressor}</dt>
                    <dd>
                      {[
                        r.compressor.poupados ? t.poupou.compressorPoupou(tokens(r.compressor.poupados), r.compressor.poupadosUsd ? dinheiro(r.compressor.poupadosUsd) : null) : null,
                        r.compressor.observados ? t.poupou.compressorPouparia(tokens(r.compressor.observados), r.compressor.observadosUsd ? dinheiro(r.compressor.observadosUsd) : null) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                    <dt>{t.poupou.cache}</dt>
                    <dd>{t.poupou.cacheLido(pct(r.cachePct ?? 0), pct(r.cacheGravadoPct ?? 0))}</dd>
                  </dl>
                ) : null}
                <p className="t-xs t-faint">
                  {sobra > 0 ? `${t.poupou.sobra(dinheiro(sobra))} ` : ''}{t.poupou.nota}
                </p>
              </div>
            </section>
          </div>

          {verRequisicoes ? (
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.pedidos.titulo}</h2>
                  <p>{t.pedidos.texto}</p>
                </div>
                <Link className="btn btn--ghost btn--sm" href="/requisicoes">
                  {t.pedidos.verTodos}
                  <Icone nome="chevron-right" />
                </Link>
              </div>
              {r.recentes.length ? (
                <div className="card__body card__body--flush table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t.pedidos.colunas.hora}</th>
                        <th>{t.pedidos.colunas.cliente}</th>
                        <th>{t.pedidos.colunas.rota}</th>
                        <th>{t.pedidos.colunas.status}</th>
                        <th className="num">{t.pedidos.colunas.latencia}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.recentes.map((q) => (
                        <tr key={q.id} className="is-clickable">
                          <td className="t-mono t-nowrap">
                            <Link className="linha-link" href={urlDasRequisicoes({ id: q.id })} aria-label={t.pedidos.abrir(q.id)}>
                              {datas.hora(q.em)}
                            </Link>
                          </td>
                          <td>{q.cliente}</td>
                          <td>
                            <span className="route-inline">
                              <span className="t-mono t-faint">{q.pedido}</span>
                              <Icone nome="chevron-right" />
                              {q.conta ? <span className="t-mono">{q.conta}</span> : <span className="t-stop" title={motivoLegivel(q.motivoDoBloqueio)}>{ehBloqueioDaPolitica(q.motivoDoBloqueio) ? t.pedidos.bloqueada : t.pedidos.falhou}</span>}
                              {q.tentativas > 1 ? <span className="badge badge--hold">{plural(q.tentativas - 1, ...est.plural.desvio)}</span> : null}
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
                  <Vazio icone="list" titulo={t.pedidos.vazio.titulo} texto={t.pedidos.vazio.texto} />
                </div>
              )}
            </section>
          ) : null}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
