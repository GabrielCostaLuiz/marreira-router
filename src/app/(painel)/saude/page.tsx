import Link from 'next/link';
import { Osso } from '@/components/esqueleto';
import { FaixaDeDisponibilidade, Linhas, type BlocoDeDisponibilidade } from '@/components/graficos';
import { CabecalhoDaPagina, EsperasDosModelos, EstadoDaConta, EstadoDoCircuito, Lampada, Vazio } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { daqui, ha, ms, noFuso, pct } from '@/lib/formato';
import { urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { saudeDasContas } from '@/server/painel/saude-das-contas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasPecas } from '@/i18n/pecas';
import { textosDe } from '@/i18n/servidor';
import { BotaoReligar } from './religar';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('health');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ORDEM_DA_LEGENDA: BlocoDeDisponibilidade[] = ['ok', 'warn', 'hold', 'down', 'off'];

export default async function Saude({ searchParams }: Props) {
  const [cabecalhos, pecas] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasPecas)]);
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
      <section className="readouts" aria-label="Circuitos e esperas">
        <div className="readout">
          <span className="t-label">Circuito fechado</span>
          <span className="readout__value t-go">{s.circuitos.closed ?? 0}</span>
          <span className="readout__meta">contas com tráfego normal</span>
        </div>
        <div className="readout">
          <span className="t-label">Meio-aberto</span>
          <span className="readout__value t-caution">{s.circuitos.half ?? 0}</span>
          <span className="readout__meta">a próxima requisição testa a conta</span>
        </div>
        <div className="readout">
          <span className="t-label">Aberto</span>
          <span className="readout__value t-stop">{s.circuitos.open ?? 0}</span>
          <span className="readout__meta">fora da rota</span>
        </div>
        <div className="readout">
          <span className="t-label">Em espera</span>
          <span className="readout__value t-hold">{s.emEspera}</span>
          <span className="readout__meta">aguardando a cota renovar</span>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Contas nas últimas 24 horas</h2>
            <p>Cada bloco é meia hora, pelas tentativas reais. Passe o mouse para ver o horário.</p>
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
                  <th>Conta</th>
                  <th>Circuito</th>
                  <th>Últimas 24 h</th>
                  <th className="num">p50 / p95</th>
                  <th className="num">Sucesso</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.contas.map((c) => {
                  // Conta com erro (401) volta à rota por decisão de quem opera; o rótulo não promete que o circuito vai aguentar.
                  const religar = c.status === 'paused' ? null : c.status === 'error' ? 'Tentar de novo' : c.circuito !== 'closed' ? 'Fechar circuito' : c.status === 'cooldown' ? 'Tirar da espera' : null;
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
                        <FaixaDeDisponibilidade blocos={c.blocos} rotulos={rotulosDosBlocos} descricao={`Disponibilidade de ${c.ref} nas últimas 24 horas`} />
                      </td>
                      <td className="num t-nowrap">{c.p50 !== null ? `${ms(c.p50)} / ${ms(c.p95 ?? c.p50)}` : '—'}</td>
                      <td className="num" title={`${c.tentativas} tentativa(s) em 24 h`}>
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
            <Vazio icone="activity" titulo="Nenhuma conta" texto="Conecte um provedor para acompanhar a saúde das contas aqui." />
          </div>
        )}
      </section>

      <div className="grid-main-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Latência · 24 h</h2>
              <p>Mediana e p95 por hora, das tentativas que deram certo.</p>
            </div>
          </div>
          <div className="card__body stack-4">
            <TrocaNaUrl ativo={s.provedorDoGrafico ?? ''}>
              {comTrafego.length > 1 ? (
                <nav className="chip-list" aria-label="Provedor do gráfico">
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
                  descricao={`Latência mediana e p95 por hora nas últimas 24 horas${s.provedorDoGrafico ? ` (${s.provedores.find((p) => p.id === s.provedorDoGrafico)?.nome})` : ''}`}
                />
              </CorpoDaTroca>
            </TrocaNaUrl>
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Últimas falhas</h2>
              <p>Tentativas que não deram certo nas últimas 24 h.</p>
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
                        {f.conta} · {f.status ?? 'sem resposta'}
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
              <Vazio icone="check" titulo="Nenhuma falha" texto="Nenhuma tentativa falhou nas últimas 24 horas." />
            )}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Como o roteador reage a falhas</h2>
          </div>
        </div>
        <div className="card__body">
          <dl className="kv">
            <dt>429 / cota</dt>
            <dd>
              A conta entra em espera por no máximo {s.esperaMaximaMin} min, mesmo quando o provedor anuncia dias; a requisição segue na hora para a próxima candidata.
              A primeira tentativa depois da espera confirma se a cota voltou.
            </dd>
            <dt>5xx e tempo esgotado</dt>
            <dd>Tenta a próxima conta do estágio. Três falhas seguidas na mesma conta abrem o circuito por até {Math.min(s.esperaMaximaMin, 5)} min.</dd>
            <dt>Circuito aberto</dt>
            <dd>A conta sai da rota. Passada a espera, fica meio-aberta: volta como última candidata, e a primeira resposta boa fecha o circuito.</dd>
            <dt>401</dt>
            <dd>Depois de o motor tentar renovar o token, a conta fica com erro: precisa de login ou chave nova e não volta sozinha.</dd>
            <dt>403</dt>
            <dd>Só espera ({s.esperaMaximaMin} min): alguns provedores respondem 403 para modelo fora do plano, e a conta continua boa para os outros.</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}
