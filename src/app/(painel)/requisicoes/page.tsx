import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, SeloDeStatus, Vazio } from '@/components/pecas';
import { dinheiro, ms, noFuso, num, pct, tokens } from '@/lib/formato';
import { motivoLegivel } from '@/lib/rotulos';
import { urlDasRequisicoes } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { detalheDaRequisicao, FILTROS_DE_STATUS, filtrosDaUrl, LIMITE_DA_LISTA, listarRequisicoes } from '@/server/painel/requisicoes';
import { AoVivo, FiltrosDasRequisicoes } from './filtros';
import { GavetaDaRequisicao } from './gaveta';

export const metadata: Metadata = { title: 'Requisições' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Requisicoes({ searchParams }: Props) {
  await exigirPermissao('requisicoes.ver');
  const params = await searchParams;
  const filtros = filtrosDaUrl(params);
  const id = typeof params.id === 'string' ? params.id : '';
  const [lista, detalhe] = await Promise.all([listarRequisicoes(filtros), id ? detalheDaRequisicao(id) : Promise.resolve(null)]);
  const datas = noFuso(lista.fuso);
  const filtrado = filtros.status !== 'todas' || Boolean(filtros.chave || filtros.provedor || filtros.q);

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Operação"
        titulo="Requisições"
        descricao="Cada chamada com a rota que tomou, quantas tentativas levou e quanto custou. Clique numa linha para ver o rastro da decisão."
        acoes={
          <>
            <AoVivo pausado={Boolean(detalhe)} />
            <a className="btn" href={urlDasRequisicoes(filtros, '/requisicoes/csv')} download>
              <Icone nome="download" />
              Exportar CSV
            </a>
          </>
        }
      />
      <FiltrosDasRequisicoes filtros={filtros} status={FILTROS_DE_STATUS} chaves={lista.chaves.map((k) => ({ id: k.id, nome: k.status === 'active' ? k.name : `${k.name} (revogada)` }))} provedores={lista.provedores} />
      <section className="card">
        {lista.requisicoes.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table table--requests">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Cliente</th>
                  <th>Pedido</th>
                  <th>Rota final</th>
                  <th className="num">Tentativas</th>
                  <th className="num">Tokens</th>
                  <th className="num">Custo</th>
                  <th className="num">Latência</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {lista.requisicoes.map((r) => {
                  const usados = r.entrada === null && r.saida === null ? null : (r.entrada ?? 0) + (r.saida ?? 0);
                  return (
                    <tr key={r.id} className={`is-clickable${r.id === id ? ' is-selected' : ''}`}>
                      <td className="t-mono t-nowrap">
                        <Link className="linha-link" href={urlDasRequisicoes({ ...filtros, id: r.id })} scroll={false} aria-label={`Abrir a requisição ${r.id}`}>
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
                      <td className="num">{r.tentativas > 1 ? <span className="badge badge--hold">{r.tentativas} tentativas</span> : <span className="t-faint">{r.tentativas || '—'}</span>}</td>
                      <td className="num">
                        {usados === null ? (
                          <span className="t-faint" title="O provedor não relatou o uso">
                            —
                          </span>
                        ) : (
                          <span className="cell-main">
                            <strong>
                              {tokens(usados)}
                              {r.estimado ? '*' : ''}
                            </strong>
                            <span>{r.entrada && r.cache ? `${pct((r.cache / r.entrada) * 100)} cache` : '—'}</span>
                          </span>
                        )}
                      </td>
                      <td className="num">{r.custoUsd ? dinheiro(r.custoUsd) : <span className="t-faint">{r.conta ? 'assinatura' : '—'}</span>}</td>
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
            <Vazio
              icone="filter"
              titulo={filtrado ? 'Nenhuma requisição com esses filtros' : 'Nenhuma requisição ainda'}
              texto={filtrado ? 'Limpe a busca ou escolha outro status.' : 'Assim que um cliente chamar o /v1 com uma chave, as chamadas aparecem aqui.'}
            >
              {filtrado ? (
                <Link className="btn" href="/requisicoes">
                  Limpar filtros
                </Link>
              ) : null}
            </Vazio>
          </div>
        )}
        <div className="card__foot">
          <Icone nome="info" />
          <span>
            Mostrando {num(Math.min(lista.total, LIMITE_DA_LISTA))} de {num(lista.total)} · retenção de metadados: {lista.retencaoDias} dias
            {lista.requisicoes.some((r) => r.estimado) ? ' · * uso estimado (o provedor não relatou)' : ''}
          </span>
        </div>
      </section>
      {detalhe ? <GavetaDaRequisicao key={detalhe.id} r={detalhe} fuso={lista.fuso} aoFecharIrPara={urlDasRequisicoes(filtros)} /> : null}
    </div>
  );
}
