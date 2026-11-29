import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Estado, Leitura, Leituras, Medidor, Selo, Vazio } from '@/components/pecas';
import { seloDoProvedor } from '@/lib/selos';
import { linkPublico } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { listarChaves, type ChaveNaLista } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasChaves } from '@/i18n/chaves';
import { textosComuns } from '@/i18n/comum';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import type { TextosDasChaves } from '@/i18n/pt/chaves';
import type { Formato } from '@/lib/formato';
import { MenuDaChave } from '../acoes-da-chave';
import { rotuloDosModelos } from '../rotulos';
import { tituloDaTela } from '../../titulo';

export const generateMetadata = tituloDaTela('keys');

const DIA = 86_400_000;

function Orcamento({ k, t, dinheiro }: { k: ChaveNaLista; t: TextosDasChaves; dinheiro: Formato['dinheiro'] }) {
  const teto = k.limites.budgetMonthUsd;
  if (teto == null) return <span className="t-faint t-sm">{t.orcamento.semTeto}</span>;
  if (teto === 0) return <span className="t-sm">{t.orcamento.soSemCusto}</span>;
  return <Medidor rotulo={t.orcamento.gastoDeTeto(dinheiro(k.gastoNoMesUsd), dinheiro(teto))} usado={(k.gastoNoMesUsd / teto) * 100} />;
}

export default async function Chaves() {
  const [cabecalhos, t, c, { daqui, dinheiro, duracao, ha, plural }] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasChaves), textosDe(textosComuns), formatoDoPedido()]);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const chaves = await listarChaves(agora);
  const ativas = chaves.filter((k) => k.status === 'active');
  const podeGerenciar = pode(usuario.papel, 'chaves.gerenciar');
  const endereco = linkPublico('/v1');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.chaves}
        acoes={
          podeGerenciar && (
            <Link className="btn btn--primary" href="/chaves/nova">
              <Icone nome="plus" />
              {t.lista.nova}
            </Link>
          )
        }
      />
      <Leituras>
        <Leitura rotulo={t.lista.leituras.ativas} valor={ativas.length} meta={t.lista.leituras.revogadas(chaves.length - ativas.length)} />
        <Leitura rotulo={t.lista.leituras.comEscopo} valor={ativas.filter((k) => Object.values(k.escopo.providers).some((x) => x.mode !== 'all')).length} meta={t.lista.leituras.comEscopoMeta} />
        <Leitura rotulo={t.lista.leituras.comIp} valor={`${ativas.filter((k) => k.seguranca.ips.length).length}/${ativas.length}`} meta={t.lista.leituras.comIpMeta} />
        <Leitura rotulo={t.lista.leituras.expiram} valor={ativas.filter((k) => k.expiraEm && k.expiraEm.getTime() - agora < 30 * DIA).length} meta={t.lista.leituras.expiramMeta} />
      </Leituras>
      <section className="card">
        {chaves.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t.lista.colunas.chave}</th>
                  <th>{t.lista.colunas.alcance}</th>
                  <th>{t.lista.colunas.modelos}</th>
                  <th>{t.lista.colunas.orcamento}</th>
                  <th>{t.lista.colunas.ultimoUso}</th>
                  <th>{t.lista.colunas.expira}</th>
                  <th>{t.lista.colunas.estado}</th>
                  <th>
                    <span className="sr-only">{c.acoes}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {chaves.map((k) => (
                  <tr key={k.id} className={k.status === 'revoked' ? 'is-muted' : undefined}>
                    <td>
                      <span className="cell-main">
                        <strong>
                          <Link href={`/chaves/${k.id}`}>{k.nome}</Link>
                        </strong>
                        <span className="t-mono">
                          {k.prefixo}…{k.ultimos4}
                          {k.responsavel ? ` · ${k.responsavel}` : ''}
                        </span>
                      </span>
                    </td>
                    <td>
                      <div className="chip-list">
                        {k.porProvedor.map((p) => (
                          <span key={p.id} className="chip reach-chip" title={p.todas ? t.lista.alcance.todasAsContas(p.nome) : t.lista.alcance.contasAlcancadas(p.nome, p.alcancadas, p.total)}>
                            <Selo selo={seloDoProvedor(p)} tamanho="sm" />
                            {p.todas ? t.lista.alcance.todas : `${p.alcancadas}/${p.total}`}
                          </span>
                        ))}
                        {!k.porProvedor.length && <span className="t-sm t-stop">{t.lista.alcance.nenhuma}</span>}
                      </div>
                      {k.escopo.clientSelect && <span className="t-xs t-faint">{t.lista.alcance.seletorLiberado}</span>}
                    </td>
                    <td className="t-sm">{rotuloDosModelos(k.modelos, t, c, plural)}</td>
                    <td className="td-quota">
                      <Orcamento k={k} t={t} dinheiro={dinheiro} />
                    </td>
                    <td className="t-sm t-nowrap">
                      <span className="cell-main">
                        <strong>{ha(k.usadaEm, agora)}</strong>
                        <span className="t-mono">{k.ultimoIp ?? '—'}</span>
                      </span>
                    </td>
                    <td className="t-sm t-nowrap">
                      {k.status === 'revoked' ? <span className="t-faint">—</span> : k.expiraEm ? k.expiraEm.getTime() < agora ? <span className="t-stop">{t.lista.expirou}</span> : daqui(k.expiraEm, agora) : <span className="t-caution">{c.nunca}</span>}
                      {k.anteriorValeAte && <span className="t-xs t-faint"> · {t.lista.valorAnterior(duracao(k.anteriorValeAte.getTime() - agora))}</span>}
                    </td>
                    <td>
                      {k.status === 'active' ? (
                        <Estado lamp="go">{t.estado.ativa}</Estado>
                      ) : (
                        <Estado lamp="stop">{t.estado.revogada}</Estado>
                      )}
                    </td>
                    <td className="min">
                      <MenuDaChave chave={{ id: k.id, nome: k.nome, ultimos4: k.ultimos4, status: k.status }} enderecoDaApi={endereco} podeGerenciar={podeGerenciar} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="key" titulo={t.lista.vazio.titulo} texto={t.lista.vazio.texto}>
              {podeGerenciar && (
                <Link className="btn btn--primary" href="/chaves/nova">
                  <Icone nome="plus" />
                  {t.lista.nova}
                </Link>
              )}
            </Vazio>
          </div>
        )}
        <div className="card__foot">
          <Icone nome="lock" />
          <span>{t.lista.rodape}</span>
        </div>
      </section>
    </div>
  );
}
