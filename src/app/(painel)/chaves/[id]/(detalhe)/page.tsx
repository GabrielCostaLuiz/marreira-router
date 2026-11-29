import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BlocoDeCodigo } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Cartao, Estado, Lampada, Leitura, Leituras, Medidor, Selo, SeloDeStatus, Vazio } from '@/components/pecas';
import { daqui, dinheiro, ha, noFuso, num, plural, tokens } from '@/lib/formato';
import { ESTADO_DA_CONTA, motivoLegivel } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { linkPublico, urlDasRequisicoes } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { obterFoto } from '@/server/foto';
import { detalheDaChave } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { BotoesDaChave } from '../../acoes-da-chave';
import { rotuloDosModelos } from '../../rotulos';
import { tituloDoCabecalho } from '../../../titulo';

export const generateMetadata = tituloDoCabecalho('chave');

export default async function DetalheDaChave({ params }: { params: Promise<{ id: string }> }) {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const detalhe = await detalheDaChave((await params).id, agora, { comRequisicoes: pode(usuario.papel, 'requisicoes.ver') });
  if (!detalhe) notFound();
  const { chave: k, alcance, recentes } = detalhe;
  const { configuracao } = await obterFoto();
  const datas = noFuso(configuracao.prefs.tz);
  const ativa = k.status === 'active';
  const teto = k.limites.budgetMonthUsd;
  const endereco = linkPublico('/v1');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo={cabecalhos.chave.sobretitulo}
        titulo={k.nome}
        descricao={
          <>
            {ativa ? <Estado lamp="go">Ativa</Estado> : <Estado lamp="stop">Revogada</Estado>} · <code>{k.prefixo}…{k.ultimos4}</code> · criada {ha(k.criadaEm, agora)}
            {k.responsavel ? ` · responsável: ${k.responsavel}` : ''}
          </>
        }
        acoes={ativa && pode(usuario.papel, 'chaves.gerenciar') && <BotoesDaChave chave={{ id: k.id, nome: k.nome, ultimos4: k.ultimos4, status: k.status }} enderecoDaApi={endereco} />}
      />
      {k.anteriorValeAte && (
        <div className="callout">
          <Icone nome="refresh" />
          <div className="callout__body">
            <span>
              Rotacionada: o valor anterior ainda autentica como esta chave até {datas.diaHora(k.anteriorValeAte)} ({daqui(k.anteriorValeAte, agora)}).
            </span>
          </div>
        </div>
      )}
      <Leituras>
        <Leitura rotulo="Requisições · 24 h" valor={num(detalhe.requisicoes24h)} />
        <Leitura rotulo="Tokens · 24 h" valor={tokens(detalhe.tokens24h)} meta={k.limites.tpm ? `limite ${tokens(k.limites.tpm)}/min` : 'sem limite por minuto'} />
        <Leitura rotulo="Gasto no mês" valor={dinheiro(k.gastoNoMesUsd)} meta={teto != null ? `teto ${dinheiro(teto)} · ${k.limites.onBudget === 'block' ? 'bloqueia' : 'rebaixa'}` : 'sem teto'} />
        <Leitura rotulo="Último uso" valor={k.usadaEm ? ha(k.usadaEm, agora).replace('há ', '') : '—'} meta={<span className="t-mono">{k.ultimoIp ?? '—'}</span>} />
      </Leituras>
      <div className="grid-main-side">
        <div className="stack-6">
          <Cartao titulo="Alcance" descricao={`${plural(k.contasNoAlcance, 'conta', 'contas')}${k.escopo.clientSelect ? ' · o cliente pode escolher entre elas' : ' · o cliente não escolhe conta'}`}>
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
                        {p.contas.map((c) => (
                          <span key={c.id} className="chip" title={`${p.nome} · ${c.rotulo}`}>
                            <Lampada tipo={ESTADO_DA_CONTA[c.status]?.lamp ?? 'go'} />
                            <span className="t-mono">
                              {p.id}@{c.alias}
                            </span>
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="t-sm t-stop">Nenhuma conta no alcance: toda requisição com esta chave é recusada.</p>
              )}
            </div>
            <dl className="kv kv--compact">
              <dt>Modelos</dt>
              <dd>{rotuloDosModelos(k.modelos)}</dd>
            </dl>
          </Cartao>
          {recentes && (
            <Cartao
              titulo="Últimas requisições desta chave"
              corpo="colado"
              acoes={
                <Link className="btn btn--ghost btn--sm" href={urlDasRequisicoes({ chave: k.id })}>
                  Abrir registro
                  <Icone nome="arrow-right" />
                </Link>
              }
            >
              {recentes.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Hora</th>
                        <th>Pedido</th>
                        <th>Rota</th>
                        <th>Status</th>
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
                <Vazio icone="list" titulo="Sem requisições ainda" texto="Assim que a chave for usada, as chamadas aparecem aqui." />
              )}
            </Cartao>
          )}
        </div>
        <aside className="stack-6">
          <Cartao titulo="Limites">
            <dl className="kv kv--compact">
              <dt>Por minuto</dt>
              <dd>
                {k.limites.rpm || '∞'} req · {k.limites.tpm ? tokens(k.limites.tpm) : '∞'} tokens
              </dd>
              <dt>Simultâneas</dt>
              <dd>{k.limites.conc || '∞'}</dd>
              <dt>Teto diário</dt>
              <dd>{k.limites.budgetDayUsd != null ? dinheiro(k.limites.budgetDayUsd) : '—'}</dd>
            </dl>
            {teto == null ? <span className="t-faint t-sm">Sem teto mensal</span> : teto === 0 ? <span className="t-sm">Só rotas sem custo</span> : <Medidor rotulo={`${dinheiro(k.gastoNoMesUsd)} de ${dinheiro(teto)}`} usado={(k.gastoNoMesUsd / teto) * 100} />}
          </Cartao>
          <Cartao titulo="Segurança">
            <dl className="kv kv--compact">
              <dt>Expira</dt>
              <dd>{k.expiraEm ? `${datas.dataLonga(k.expiraEm)} (${daqui(k.expiraEm, agora)})` : <span className="t-caution">nunca</span>}</dd>
              <dt>IPs</dt>
              <dd>
                {k.seguranca.ips.length ? (
                  k.seguranca.ips.map((ip) => (
                    <code key={ip} className="t-mono">
                      {ip}{' '}
                    </code>
                  ))
                ) : (
                  <span className="t-caution">qualquer origem</span>
                )}
              </dd>
              <dt>Diagnóstico</dt>
              <dd>{k.seguranca.diagnostico ? <span className="t-caution">X-MR-Dry-Run e X-MR-Explain liberados</span> : 'desligado'}</dd>
              <dt>ElevenLabs nativo</dt>
              <dd>
                {k.seguranca.elevenlabs === 'tudo' ? (
                  <span className="t-caution">tudo, inclusive clonar e apagar vozes</span>
                ) : k.seguranca.elevenlabs === 'gerar' ? (
                  'só gerar e ler'
                ) : (
                  'desligado'
                )}
              </dd>
              <dt>Conteúdo</dt>
              <dd>não guardado (só metadados)</dd>
            </dl>
          </Cartao>
          <Cartao titulo="Como usar">
            <BlocoDeCodigo titulo="Base URL" codigo={endereco} />
            <BlocoDeCodigo
              titulo="Fixando contas"
              codigo={k.escopo.clientSelect ? '"model": "cc/claude-opus-5-5@{principal,time-b}"\n# ou\nX-MR-Accounts: principal,time-b' : '# Esta chave não aceita seletor de conta.\n# Pedidos com @conta recebem 403.'}
            />
          </Cartao>
        </aside>
      </div>
    </div>
  );
}
