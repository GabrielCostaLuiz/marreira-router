import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, SeloDeStatus, Vazio } from '@/components/pecas';
import { urlDasRequisicoes } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { detalheDaRequisicao, FILTROS_DE_STATUS, filtrosDaUrl, LIMITE_DA_LISTA, listarRequisicoes, type FiltroDeStatus } from '@/server/painel/requisicoes';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosComuns } from '@/i18n/comum';
import { textosDasRequisicoes } from '@/i18n/requisicoes';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { AoVivo, FiltrosDasRequisicoes } from './filtros';
import { GavetaDaRequisicao } from './gaveta';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('requests');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Requisicoes({ searchParams }: Props) {
  const [cabecalhos, t, c, { dinheiro, ms, noFuso, num, pct, plural, tokens }, { motivoLegivel }] = await Promise.all([
    textosDe(textosDosCabecalhos),
    textosDe(textosDasRequisicoes),
    textosDe(textosComuns),
    formatoDoPedido(),
    rotulosDoPedido(),
  ]);
  await exigirPermissao('requisicoes.ver');
  const params = await searchParams;
  const filtros = filtrosDaUrl(params);
  const id = typeof params.id === 'string' ? params.id : '';
  const [lista, detalhe] = await Promise.all([listarRequisicoes(filtros), id ? detalheDaRequisicao(id) : Promise.resolve(null)]);
  const datas = noFuso(lista.fuso);
  const filtrado = filtros.status !== 'todas' || Boolean(filtros.chave || filtros.provedor || filtros.q);
  // Os filtros de status são os da fonte única do servidor (a chave é o código da URL); o rótulo vem do dicionário.
  const status = Object.fromEntries(Object.keys(FILTROS_DE_STATUS).map((k) => [k, t.filtros.status[k as FiltroDeStatus]]));

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.requisicoes}
        acoes={
          <>
            <AoVivo pausado={Boolean(detalhe)} />
            <a className="btn" href={urlDasRequisicoes(filtros, '/requisicoes/csv')} download>
              <Icone nome="download" />
              {t.exportarCsv}
            </a>
          </>
        }
      />
      <FiltrosDasRequisicoes filtros={filtros} status={status} chaves={lista.chaves.map((k) => ({ id: k.id, nome: k.status === 'active' ? k.name : t.filtros.revogada(k.name) }))} provedores={lista.provedores} />
      <section className="card">
        {lista.requisicoes.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table table--requests">
              <thead>
                <tr>
                  <th>{t.colunas.hora}</th>
                  <th>{t.colunas.cliente}</th>
                  <th>{t.colunas.pedido}</th>
                  <th>{t.colunas.rotaFinal}</th>
                  <th className="num">{t.colunas.tentativas}</th>
                  <th className="num">{t.colunas.tokens}</th>
                  <th className="num">{t.colunas.custo}</th>
                  <th className="num">{t.colunas.latencia}</th>
                  <th>{t.colunas.status}</th>
                </tr>
              </thead>
              <tbody>
                {lista.requisicoes.map((r) => {
                  const usados = r.entrada === null && r.saida === null ? null : (r.entrada ?? 0) + (r.saida ?? 0);
                  return (
                    <tr key={r.id} className={`is-clickable${r.id === id ? ' is-selected' : ''}`}>
                      <td className="t-mono t-nowrap">
                        <Link className="linha-link" href={urlDasRequisicoes({ ...filtros, id: r.id })} scroll={false} aria-label={t.lista.abrir(r.id)}>
                          {datas.hora(r.em)}
                        </Link>
                      </td>
                      <td>
                        <span className="cell-main">
                          <strong>{r.cliente}</strong>
                          <span>{r.chave}</span>
                        </span>
                      </td>
                      <td className="t-mono t-sm">{r.pedido}</td>
                      <td>
                        {r.conta ? (
                          <span className="cell-main">
                            <strong className="t-mono">{r.conta}</strong>
                            <span className="t-mono">{r.modeloServido}</span>
                          </span>
                        ) : (
                          <span className="t-stop t-sm">{motivoLegivel(r.motivoDoBloqueio)}</span>
                        )}
                      </td>
                      <td className="num">{r.tentativas > 1 ? <span className="badge badge--hold">{plural(r.tentativas, ...c.plural.tentativa)}</span> : <span className="t-faint">{r.tentativas || '—'}</span>}</td>
                      <td className="num">
                        {usados === null ? (
                          <span className="t-faint" title={t.lista.semUso}>
                            —
                          </span>
                        ) : (
                          <span className="cell-main">
                            <strong>
                              {tokens(usados)}
                              {r.estimado ? '*' : ''}
                            </strong>
                            <span>{r.entrada && r.cache ? t.lista.cache(pct((r.cache / r.entrada) * 100)) : '—'}</span>
                          </span>
                        )}
                      </td>
                      <td className="num">{r.custoUsd ? dinheiro(r.custoUsd) : <span className="t-faint">{r.conta ? t.lista.assinatura : '—'}</span>}</td>
                      <td className="num">{ms(r.latenciaMs)}</td>
                      <td>
                        <SeloDeStatus status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="filter" titulo={filtrado ? t.vazio.comFiltro.titulo : t.vazio.semFiltro.titulo} texto={filtrado ? t.vazio.comFiltro.texto : t.vazio.semFiltro.texto}>
              {filtrado ? (
                <Link className="btn" href="/requisicoes">
                  {t.vazio.limpar}
                </Link>
              ) : null}
            </Vazio>
          </div>
        )}
        <div className="card__foot">
          <Icone nome="info" />
          <span>
            {t.rodape.mostrando(num(Math.min(lista.total, LIMITE_DA_LISTA)), num(lista.total))} · {t.rodape.retencao(lista.retencaoDias)}
            {lista.requisicoes.some((r) => r.estimado) ? ` · ${t.rodape.estimado}` : ''}
          </span>
        </div>
      </section>
      {detalhe ? <GavetaDaRequisicao key={detalhe.id} r={detalhe} fuso={lista.fuso} aoFecharIrPara={urlDasRequisicoes(filtros)} /> : null}
    </div>
  );
}
