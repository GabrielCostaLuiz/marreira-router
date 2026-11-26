import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Estado, Leitura, Leituras, Medidor, Selo, Vazio } from '@/components/pecas';
import { daqui, dinheiro, ha } from '@/lib/formato';
import { seloDoProvedor } from '@/lib/selos';
import { linkPublico } from '@/lib/url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { listarChaves, type ChaveNaLista } from '@/server/painel/chaves';
import { MenuDaChave } from './acoes-da-chave';
import { rotuloDosModelos } from './rotulos';

export const metadata: Metadata = { title: 'Chaves de API' };

const DIA = 86_400_000;

function Orcamento({ k }: { k: ChaveNaLista }) {
  const teto = k.limites.budgetMonthUsd;
  if (teto == null) return <span className="t-faint t-sm">Sem teto mensal</span>;
  if (teto === 0) return <span className="t-sm">Só rotas sem custo</span>;
  return <Medidor rotulo={`${dinheiro(k.gastoNoMesUsd)} de ${dinheiro(teto)}`} usado={(k.gastoNoMesUsd / teto) * 100} />;
}

export default async function Chaves() {
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const chaves = await listarChaves(agora);
  const ativas = chaves.filter((k) => k.status === 'active');
  const podeGerenciar = pode(usuario.papel, 'chaves.gerenciar');
  const endereco = linkPublico('/v1');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Acesso"
        titulo="Chaves de API"
        descricao="Cada chave diz exatamente o que alcança: quais contas de cada provedor, quais modelos e combos, quanto pode gastar e de onde pode chamar."
        acoes={
          podeGerenciar && (
            <Link className="btn btn--primary" href="/chaves/nova">
              <Icone nome="plus" />
              Nova chave
            </Link>
          )
        }
      />
      <Leituras>
        <Leitura rotulo="Chaves ativas" valor={ativas.length} meta={`${chaves.length - ativas.length} revogada(s) no histórico`} />
        <Leitura rotulo="Com escopo por conta" valor={ativas.filter((k) => Object.values(k.escopo.providers).some((x) => x.mode !== 'all')).length} meta="escolhem contas específicas" />
        <Leitura rotulo="Com lista de IP" valor={`${ativas.filter((k) => k.seguranca.ips.length).length}/${ativas.length}`} meta="as demais aceitam qualquer origem" />
        <Leitura rotulo="Expiram em 30 dias" valor={ativas.filter((k) => k.expiraEm && k.expiraEm.getTime() - agora < 30 * DIA).length} meta="rotação sugerida antes" />
      </Leituras>
      <section className="card">
        {chaves.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Chave</th>
                  <th>Alcance</th>
                  <th>Modelos</th>
                  <th>Orçamento do mês</th>
                  <th>Último uso</th>
                  <th>Expira</th>
                  <th>Estado</th>
                  <th>
                    <span className="sr-only">Ações</span>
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
                          <span key={p.id} className="chip reach-chip" title={`${p.nome}: ${p.todas ? 'todas as contas' : `${p.alcancadas} de ${p.total} contas`}`}>
                            <Selo selo={seloDoProvedor(p)} tamanho="sm" />
                            {p.todas ? 'todas' : `${p.alcancadas}/${p.total}`}
                          </span>
                        ))}
                        {!k.porProvedor.length && <span className="t-sm t-stop">nenhuma conta</span>}
                      </div>
                      {k.escopo.clientSelect && <span className="t-xs t-faint">seletor do cliente liberado</span>}
                    </td>
                    <td className="t-sm">{rotuloDosModelos(k.modelos)}</td>
                    <td className="td-quota">
                      <Orcamento k={k} />
                    </td>
                    <td className="t-sm t-nowrap">
                      <span className="cell-main">
                        <strong>{ha(k.usadaEm, agora)}</strong>
                        <span className="t-mono">{k.ultimoIp ?? '—'}</span>
                      </span>
                    </td>
                    <td className="t-sm t-nowrap">
                      {k.status === 'revoked' ? <span className="t-faint">—</span> : k.expiraEm ? k.expiraEm.getTime() < agora ? <span className="t-stop">expirou</span> : daqui(k.expiraEm, agora) : <span className="t-caution">nunca</span>}
                      {k.anteriorValeAte && <span className="t-xs t-faint"> · valor anterior até {daqui(k.anteriorValeAte, agora).replace('em ', '')}</span>}
                    </td>
                    <td>
                      {k.status === 'active' ? (
                        <Estado lamp="go">Ativa</Estado>
                      ) : (
                        <Estado lamp="stop">Revogada</Estado>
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
            <Vazio icone="key" titulo="Nenhuma chave ainda" texto="Crie a primeira chave e aponte seus clientes (Claude Code, Codex, Cursor) para o roteador.">
              {podeGerenciar && (
                <Link className="btn btn--primary" href="/chaves/nova">
                  <Icone nome="plus" />
                  Nova chave
                </Link>
              )}
            </Vazio>
          </div>
        )}
        <div className="card__foot">
          <Icone nome="lock" />
          <span>O roteador guarda só o hash de cada chave (HMAC-SHA-256 com segredo do cofre). O valor completo aparece uma única vez, na criação ou na rotação.</span>
        </div>
      </section>
    </div>
  );
}
