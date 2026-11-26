import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Vazio } from '@/components/pecas';
import { num, pct } from '@/lib/formato';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { listarCombos, type ComboNaLista } from '@/server/painel/combos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { AtivoDoCombo, MenuDoCombo } from './linha';
import { TIPOS_DE_COMBO } from './rotulos';

export const metadata: Metadata = { title: 'Combos' };

function Trilho({ c }: { c: ComboNaLista }) {
  return (
    <ol className="mini-track" aria-label="Estágios">
      {c.estagios.map((e, i) => (
        <li key={i}>
          <span className={`mini-track__dot${e.atendendo ? '' : ' is-dead'}`} aria-hidden="true" />
          <span className="t-mono">{e.modelo}</span>
          <span className="t-xs t-faint">
            {e.atendendo}/{e.contas} contas
          </span>
        </li>
      ))}
    </ol>
  );
}

export default async function Combos() {
  const usuario = await exigirPermissao('painel.ver');
  const combos = await listarCombos(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Roteamento"
        titulo="Combos"
        descricao="Um combo é um nome que o cliente chama como se fosse um modelo. Por trás, uma linha de estágios: se o primeiro esgota ou falha, o próximo assume, sem o cliente perceber."
        acoes={
          podeEditar ? (
            <Link className="btn btn--primary" href="/combos/novo">
              <Icone nome="plus" />
              Novo combo
            </Link>
          ) : undefined
        }
      />
      <div className="grid-3 kind-cards">
        {Object.values(TIPOS_DE_COMBO).map((t) => (
          <div key={t.rotulo} className="kind-card">
            <span className="t-label">{t.rotulo}</span>
            <p>{t.descricao}</p>
          </div>
        ))}
      </div>
      {combos.length ? (
        <section className="card">
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Combo</th>
                  <th>Estágios</th>
                  <th className="num">Req. 24 h</th>
                  <th className="num">Desvios</th>
                  <th>Ativo</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link className="cell-main" href={`/combos/${encodeURIComponent(c.id)}`}>
                        <strong className="t-mono">{c.id}</strong>
                        <span>{[TIPOS_DE_COMBO[c.tipo].rotulo, c.descricao].filter(Boolean).join(' · ')}</span>
                      </Link>
                    </td>
                    <td>
                      <Trilho c={c} />
                    </td>
                    <td className="num">{num(c.requisicoes24h)}</td>
                    <td className="num" title="Requisições servidas por um estágio depois do primeiro">
                      {c.requisicoes24h ? pct((c.desvios24h / c.requisicoes24h) * 100) : '—'}
                    </td>
                    <td>
                      <AtivoDoCombo id={c.id} ativo={c.ativo} podeEditar={podeEditar} />
                    </td>
                    <td className="min">
                      <MenuDoCombo id={c.id} podeEditar={podeEditar} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <Vazio icone="workflow" titulo="Nenhum combo" texto="Monte uma linha de estágios para o cliente chamar por um nome só, com troca automática quando um estágio esgota.">
          {podeEditar ? (
            <Link className="btn btn--primary" href="/combos/novo">
              <Icone nome="plus" />
              Novo combo
            </Link>
          ) : null}
        </Vazio>
      )}
    </div>
  );
}
