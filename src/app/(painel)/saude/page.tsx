import Link from 'next/link';
import { Osso } from '@/components/esqueleto';
import { FaixaDeDisponibilidade, Linhas, type BlocoDeDisponibilidade } from '@/components/graficos';
import { CabecalhoDaPagina, EsperasDosModelos, EstadoDaConta, EstadoDoCircuito, Lampada, Vazio } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { saudeDasContas } from '@/server/painel/saude-das-contas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosComuns } from '@/i18n/comum';
import { textosDasContas } from '@/i18n/contas';
import { textosDasPecas } from '@/i18n/pecas';
import { textosDaSaude } from '@/i18n/saude';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import { BotaoReligar } from './religar';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('health');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ORDEM_DA_LEGENDA: BlocoDeDisponibilidade[] = ['ok', 'warn', 'hold', 'down', 'off'];

export default async function Saude({ searchParams }: Props) {
  const [cabecalhos, pecas, t, comum, { acoes }, { daqui, ha, ms, noFuso, pct }] = await Promise.all([
    textosDe(textosDosCabecalhos),
    textosDe(textosDasPecas),
    textosDe(textosDaSaude),
    textosDe(textosComuns),
    textosDe(textosDasContas),
    formatoDoPedido(),
  ]);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const params = await searchParams;
  const s = await saudeDasContas(typeof params.provedor === 'string' ? params.provedor : null, agora);
  const datas = noFuso(s.fuso);
  const operar = pode(usuario.papel, 'contas.operar');
  const verRequisicoes = pode(usuario.papel, 'requisicoes.ver');
  const rotulosDosBlocos = Array.from({ length: s.contas[0]?.blocos.length ?? 0 }, (_, i) => datas.diaHora(s.inicioDosBlocos + i * s.blocoMs));
  const comTrafego = s.provedores.filter((p) => p.comTrafego);

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.saude}
      />
      <section className="readouts" aria-label={t.leituras.rotulo}>
        <div className="readout">
          <span className="t-label">{t.leituras.fechado.rotulo}</span>
          <span className="readout__value t-go">{s.circuitos.closed ?? 0}</span>
          <span className="readout__meta">{t.leituras.fechado.meta}</span>
        </div>
        <div className="readout">
          <span className="t-label">{t.leituras.meioAberto.rotulo}</span>
          <span className="readout__value t-caution">{s.circuitos.half ?? 0}</span>
          <span className="readout__meta">{t.leituras.meioAberto.meta}</span>
        </div>
        <div className="readout">
          <span className="t-label">{t.leituras.aberto.rotulo}</span>
          <span className="readout__value t-stop">{s.circuitos.open ?? 0}</span>
          <span className="readout__meta">{t.leituras.aberto.meta}</span>
        </div>
        <div className="readout">
          <span className="t-label">{t.leituras.emEspera.rotulo}</span>
          <span className="readout__value t-hold">{s.emEspera}</span>
          <span className="readout__meta">{t.leituras.emEspera.meta}</span>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.contas.titulo}</h2>
            <p>{t.contas.texto}</p>
          </div>
          <div className="legend">
            {ORDEM_DA_LEGENDA.map((b) => (
              <span key={b}>
                <i className={`uptime__c uptime__c--${b}`} />
                {pecas.grafico.bloco[b]}
              </span>
            ))}
          </div>
        </div>
        {s.contas.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table table--health">
              <thead>
                <tr>
                  <th>{t.contas.colunas.conta}</th>
                  <th>{t.contas.colunas.circuito}</th>
                  <th>{t.contas.colunas.ultimas24h}</th>
                  <th className="num">p50 / p95</th>
                  <th className="num">{t.contas.colunas.sucesso}</th>
                  <th>
                    <span className="sr-only">{comum.acoes}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.contas.map((c) => {
                  // Conta com erro (401) volta à rota por decisão de quem opera; o rótulo não promete que o circuito vai aguentar.
                  const religar = c.status === 'paused' ? null : c.status === 'error' ? comum.tentarDeNovo : c.circuito !== 'closed' ? acoes.fecharCircuito : c.status === 'cooldown' ? acoes.tirarDaEspera : null;
                  return (
                    <tr key={c.id}>
                      <td>
                        <span className="cell-main">
                          <Link href={`/provedores/${c.provedorId}`}>
                            <strong className="t-mono">{c.ref}</strong>
                          </Link>
                          {c.erro && c.status === 'error' ? (
                            <span className="t-stop acc-err" title={c.erro}>
                              {c.erro}
                            </span>
                          ) : (
                            <>
                              <EstadoDaConta status={c.status} volta={c.cooldownAte ? daqui(c.cooldownAte, agora) : null} />
                              <EsperasDosModelos esperas={c.esperasPorModelo} agora={agora} />
                            </>
                          )}
                        </span>
                      </td>
                      <td>
                        <EstadoDoCircuito circuito={c.circuito} />
                      </td>
                      <td>
                        <FaixaDeDisponibilidade blocos={c.blocos} rotulos={rotulosDosBlocos} descricao={t.contas.disponibilidade(c.ref)} />
                      </td>
                      <td className="num t-nowrap">{c.p50 !== null ? `${ms(c.p50)} / ${ms(c.p95 ?? c.p50)}` : '—'}</td>
                      <td className="num" title={t.contas.tentativas(c.tentativas)}>
                        {c.sucesso !== null ? pct(c.sucesso) : '—'}
                      </td>
                      <td className="min">{religar && operar ? <BotaoReligar contaId={c.id} conta={c.ref} rotulo={religar} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="activity" titulo={t.contas.vazio.titulo} texto={t.contas.vazio.texto} />
          </div>
        )}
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
            <TrocaNaUrl ativo={s.provedorDoGrafico ?? ''}>
              {comTrafego.length > 1 ? (
                <nav className="chip-list" aria-label={t.latencia.provedorDoGrafico}>
                  {comTrafego.map((p) => (
                    <LinkDaTroca key={p.id} alvo={p.id} className="chip chip--btn" href={`/saude?provedor=${encodeURIComponent(p.id)}`}>
                      {p.nome}
                    </LinkDaTroca>
                  ))}
                </nav>
              ) : null}
              <CorpoDaTroca esqueleto={<Osso bloco altura={234} />}>
                <Linhas
                  series={[
                    { rotulo: 'p50', cor: 'var(--series-1)', valores: s.latenciaPorHora.map((h) => h.p50) },
                    { rotulo: 'p95', cor: 'var(--series-2)', valores: s.latenciaPorHora.map((h) => h.p95) },
                  ]}
                  rotulosX={s.latenciaPorHora.map((h) => `${datas.hm(h.inicio).slice(0, 2)}h`)}
                  titulosX={s.latenciaPorHora.map((h) => datas.diaHora(h.inicio))}
                  formatar={(v) => (v ? ms(v) : '0 ms')}
                  descricao={t.latencia.descricao(s.provedorDoGrafico ? (s.provedores.find((p) => p.id === s.provedorDoGrafico)?.nome ?? null) : null)}
                />
              </CorpoDaTroca>
            </TrocaNaUrl>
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
            {s.falhas.length ? (
              <ol className="timeline">
                {s.falhas.map((f, i) => (
                  <li key={i} className="timeline__item">
                    <Lampada tipo={f.status === 429 ? 'hold' : 'stop'} />
                    <div className="grow">
                      <strong className="t-mono">
                        {f.conta} · {f.status ?? t.falhas.semResposta}
                      </strong>
                      <p className="t-sm t-muted acc-err" title={f.erro ?? undefined}>
                        {f.erro ?? f.modelo}
                      </p>
                    </div>
                    {verRequisicoes ? (
                      <Link className="t-xs t-faint t-nowrap" href={urlDasRequisicoes({ id: f.requisicaoId })}>
                        {ha(f.em, agora)}
                      </Link>
                    ) : (
                      <time className="t-xs t-faint t-nowrap">{ha(f.em, agora)}</time>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <Vazio icone="check" titulo={t.falhas.vazio.titulo} texto={t.falhas.vazio.texto} />
            )}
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
          <dl className="kv">
            <dt>{t.reacao.cota.termo}</dt>
            <dd>{t.reacao.cota.texto(s.esperaMaximaMin)}</dd>
            <dt>{t.reacao.erroDoProvedor.termo}</dt>
            <dd>{t.reacao.erroDoProvedor.texto(Math.min(s.esperaMaximaMin, 5))}</dd>
            <dt>{t.reacao.circuitoAberto.termo}</dt>
            <dd>{t.reacao.circuitoAberto.texto}</dd>
            <dt>401</dt>
            <dd>{t.reacao.naoAutorizado}</dd>
            <dt>403</dt>
            <dd>{t.reacao.proibido(s.esperaMaximaMin)}</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}
