import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BlocoDeCodigo } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Cartao, Estado, Lampada, Leitura, Leituras, Medidor, Selo, SeloDeStatus, Vazio } from '@/components/pecas';
import { periodoDaUrl } from '@/lib/periodos';
import { seloDoProvedor } from '@/lib/selos';
import { linkPublico, urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { obterFoto } from '@/server/foto';
import { detalheDaChave } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasChaves } from '@/i18n/chaves';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { BotoesDaChave } from '../../acoes-da-chave';
import { rotuloDosModelos } from '../../rotulos';
import { CartaoDeUso } from './uso';
import { tituloDoCabecalho } from '../../../titulo';

export const generateMetadata = tituloDoCabecalho('chave');

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DetalheDaChave({ params, searchParams }: Props) {
  const [cabecalhos, t, c, economia, formato, { ESTADO_DA_CONTA, motivoLegivel }] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasChaves), textosDe(textosComuns), textosDe(textosDaCompressao), formatoDoPedido(), rotulosDoPedido()]);
  const { daqui, dinheiro, duracao, ha, noFuso, num, plural, tokens } = formato;
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const periodo = periodoDaUrl((await searchParams).periodo);
  const detalhe = await detalheDaChave((await params).id, agora, { comRequisicoes: pode(usuario.papel, 'requisicoes.ver') });
  if (!detalhe) notFound();
  const { chave: k, alcance, recentes } = detalhe;
  const { configuracao } = await obterFoto();
  const datas = noFuso(configuracao.prefs.tz);
  const ativa = k.status === 'active';
  const teto = k.limites.budgetMonthUsd;
  const endereco = linkPublico('/v1');
  /** O tempo desde o último uso, sem o "há"/"ago": "5 min", ou a própria palavra de "agora" quando é recente. */
  const desde = (quando: Date) => {
    const tempo = duracao(agora - quando.getTime());
    const texto = ha(quando, agora);
    return texto.includes(tempo) ? tempo : texto;
  };

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo={cabecalhos.chave.sobretitulo}
        titulo={k.nome}
        descricao={
          <>
            {ativa ? <Estado lamp="go">{t.estado.ativa}</Estado> : <Estado lamp="stop">{t.estado.revogada}</Estado>} · <code>{k.prefixo}…{k.ultimos4}</code> · {t.detalhe.criada(ha(k.criadaEm, agora))}
            {k.responsavel ? ` · ${t.detalhe.responsavel(k.responsavel)}` : ''}
          </>
        }
        acoes={ativa && pode(usuario.papel, 'chaves.gerenciar') && <BotoesDaChave chave={{ id: k.id, nome: k.nome, ultimos4: k.ultimos4, status: k.status }} enderecoDaApi={endereco} />}
      />
      {k.anteriorValeAte && (
        <div className="callout">
          <Icone nome="refresh" />
          <div className="callout__body">
            <span>{t.detalhe.rotacionada(datas.diaHora(k.anteriorValeAte), daqui(k.anteriorValeAte, agora))}</span>
          </div>
        </div>
      )}
      <Leituras>
        <Leitura rotulo={t.detalhe.leituras.requisicoes} valor={num(detalhe.requisicoes24h)} />
        <Leitura rotulo={t.detalhe.leituras.tokens} valor={tokens(detalhe.tokens24h)} meta={k.limites.tpm ? t.detalhe.leituras.limitePorMinuto(tokens(k.limites.tpm)) : t.detalhe.leituras.semLimitePorMinuto} />
        <Leitura rotulo={t.detalhe.leituras.gasto} valor={dinheiro(k.gastoNoMesUsd)} meta={teto != null ? `${t.detalhe.leituras.teto(dinheiro(teto))} · ${k.limites.onBudget === 'block' ? t.detalhe.leituras.bloqueia : t.detalhe.leituras.rebaixa}` : t.detalhe.leituras.semTeto} />
        <Leitura rotulo={t.detalhe.leituras.ultimoUso} valor={k.usadaEm ? desde(k.usadaEm) : '—'} meta={<span className="t-mono">{k.ultimoIp ?? '—'}</span>} />
      </Leituras>
      <CartaoDeUso id={k.id} nome={k.nome} periodo={periodo} agora={agora} />
      <div className="grid-main-side">
        <div className="stack-6">
          <Cartao titulo={t.detalhe.alcance.titulo} descricao={`${plural(k.contasNoAlcance, ...c.plural.conta)} · ${k.escopo.clientSelect ? t.detalhe.alcance.clienteEscolhe : t.detalhe.alcance.clienteNaoEscolhe}`}>
            <div className="reach">
              <div className="reach__key">
                <Icone nome="key" />
                <strong>{k.nome}</strong>
              </div>
              {alcance.length ? (
                <ul className="reach__list">
                  {alcance.map((p) => (
                    <li key={p.id}>
                      <div className="row-2">
                        <Selo selo={seloDoProvedor(p)} tamanho="sm" />
                        <span>{p.nome}</span>
                        <span className="t-xs t-faint push">
                          {p.contas.length}/{p.total}
                        </span>
                      </div>
                      <div className="chip-list">
                        {p.contas.map((conta) => (
                          <span key={conta.id} className="chip" title={`${p.nome} · ${conta.rotulo}`}>
                            <Lampada tipo={ESTADO_DA_CONTA[conta.status]?.lamp ?? 'go'} />
                            <span className="t-mono">
                              {p.id}@{conta.alias}
                            </span>
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="t-sm t-stop">{t.detalhe.alcance.nenhuma}</p>
              )}
            </div>
            <dl className="kv kv--compact">
              <dt>{t.detalhe.alcance.modelos}</dt>
              <dd>{rotuloDosModelos(k.modelos, t, c, plural)}</dd>
              {k.seguranca.compressao.modo !== 'herdar' ? (
                <>
                  <dt>{economia.campos.modo}</dt>
                  <dd>
                    {economia.modo[k.seguranca.compressao.modo]}
                    {k.seguranca.compressao.perfil !== 'herdar' ? ` · ${economia.perfil[k.seguranca.compressao.perfil]}` : ''}
                  </dd>
                </>
              ) : null}
              {detalhe.saidaMedia.concisa !== null ? (
                <>
                  <dt>{economia.media.rotulo}</dt>
                  <dd>{detalhe.saidaMedia.normal !== null ? economia.media.comESem(num(detalhe.saidaMedia.concisa), num(detalhe.saidaMedia.normal)) : economia.media.so(num(detalhe.saidaMedia.concisa))}</dd>
                </>
              ) : null}
            </dl>
          </Cartao>
          {recentes && (
            <Cartao
              titulo={t.detalhe.recentes.titulo}
              corpo="colado"
              acoes={
                <Link className="btn btn--ghost btn--sm" href={urlDasRequisicoes({ chave: k.id })}>
                  {t.detalhe.recentes.abrir}
                  <Icone nome="arrow-right" />
                </Link>
              }
            >
              {recentes.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t.detalhe.recentes.hora}</th>
                        <th>{t.detalhe.recentes.pedido}</th>
                        <th>{t.detalhe.recentes.rota}</th>
                        <th>{t.detalhe.recentes.status}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentes.map((r) => (
                        <tr key={r.id}>
                          <td className="t-mono">
                            <Link href={urlDasRequisicoes({ chave: k.id, id: r.id })}>{datas.hora(r.at)}</Link>
                          </td>
                          <td className="t-mono t-sm">{r.requestedModel}</td>
                          <td className="t-mono t-sm">{r.conta ?? <span className="t-stop">{motivoLegivel(r.blockReason)}</span>}</td>
                          <td>
                            <SeloDeStatus status={r.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Vazio icone="list" titulo={t.detalhe.recentes.vazioTitulo} texto={t.detalhe.recentes.vazioTexto} />
              )}
            </Cartao>
          )}
        </div>
        <aside className="stack-6">
          <Cartao titulo={t.detalhe.limites.titulo}>
            <dl className="kv kv--compact">
              <dt>{t.detalhe.limites.porMinuto}</dt>
              <dd>{t.detalhe.limites.reqETokens(String(k.limites.rpm || '∞'), k.limites.tpm ? tokens(k.limites.tpm) : '∞')}</dd>
              <dt>{t.detalhe.limites.simultaneas}</dt>
              <dd>{k.limites.conc || '∞'}</dd>
              <dt>{t.detalhe.limites.tetoDiario}</dt>
              <dd>{k.limites.budgetDayUsd != null ? dinheiro(k.limites.budgetDayUsd) : '—'}</dd>
            </dl>
            {teto == null ? <span className="t-faint t-sm">{t.orcamento.semTeto}</span> : teto === 0 ? <span className="t-sm">{t.orcamento.soSemCusto}</span> : <Medidor rotulo={t.orcamento.gastoDeTeto(dinheiro(k.gastoNoMesUsd), dinheiro(teto))} usado={(k.gastoNoMesUsd / teto) * 100} />}
          </Cartao>
          <Cartao titulo={t.detalhe.seguranca.titulo}>
            <dl className="kv kv--compact">
              <dt>{t.detalhe.seguranca.expira}</dt>
              <dd>{k.expiraEm ? `${datas.dataLonga(k.expiraEm)} (${daqui(k.expiraEm, agora)})` : <span className="t-caution">{c.nunca}</span>}</dd>
              <dt>{t.detalhe.seguranca.ips}</dt>
              <dd>
                {k.seguranca.ips.length ? (
                  k.seguranca.ips.map((ip) => (
                    <code key={ip} className="t-mono">
                      {ip}{' '}
                    </code>
                  ))
                ) : (
                  <span className="t-caution">{t.detalhe.seguranca.qualquerOrigem}</span>
                )}
              </dd>
              <dt>{t.detalhe.seguranca.diagnostico}</dt>
              <dd>{k.seguranca.diagnostico ? <span className="t-caution">{t.detalhe.seguranca.diagnosticoLiberado}</span> : t.detalhe.seguranca.desligado}</dd>
              <dt>{t.detalhe.seguranca.elevenlabs}</dt>
              <dd>
                {k.seguranca.elevenlabs === 'tudo' ? (
                  <span className="t-caution">{t.detalhe.seguranca.elevenlabsTudo}</span>
                ) : k.seguranca.elevenlabs === 'gerar' ? (
                  t.detalhe.seguranca.elevenlabsGerar
                ) : (
                  t.detalhe.seguranca.desligado
                )}
              </dd>
              <dt>{t.detalhe.seguranca.conteudo}</dt>
              <dd>{t.detalhe.seguranca.conteudoNaoGuardado}</dd>
            </dl>
          </Cartao>
          <Cartao titulo={t.detalhe.comoUsar.titulo}>
            <BlocoDeCodigo titulo={t.detalhe.comoUsar.baseUrl} codigo={endereco} />
            <BlocoDeCodigo titulo={t.detalhe.comoUsar.fixando} codigo={k.escopo.clientSelect ? t.detalhe.comoUsar.comSeletor : t.detalhe.comoUsar.semSeletor} />
          </Cartao>
        </aside>
      </div>
    </div>
  );
}
