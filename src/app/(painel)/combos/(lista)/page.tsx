import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Vazio } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { listarCombos, type ComboNaLista } from '@/server/painel/combos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDosCombos } from '@/i18n/combos';
import { textosComuns } from '@/i18n/comum';
import type { TextosDosCombos } from '@/i18n/pt/combos';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import { AtivoDoCombo, MenuDoCombo } from '../linha';
import { TiposDeCombo } from '../tipos';
import { tituloDaTela } from '../../titulo';

export const generateMetadata = tituloDaTela('combos');

function Trilho({ c, t }: { c: ComboNaLista; t: TextosDosCombos['lista'] }) {
  return (
    <ol className="mini-track" aria-label={t.trilho}>
      {c.estagios.map((e, i) => (
        <li key={i}>
          <span className={`mini-track__dot${e.atendendo ? '' : ' is-dead'}`} aria-hidden="true" />
          <span className="t-mono">{e.modelo}</span>
          <span className="t-xs t-faint">{t.atendendo(e.atendendo, e.contas)}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function Combos() {
  const [cabecalhos, t, comum, { num, pct }] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosCombos), textosDe(textosComuns), formatoDoPedido()]);
  const usuario = await exigirPermissao('painel.ver');
  const combos = await listarCombos(agoraDaRequisicao());
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.combos}
        acoes={
          podeEditar ? (
            <Link className="btn btn--primary" href="/combos/novo">
              <Icone nome="plus" />
              {t.novo}
            </Link>
          ) : undefined
        }
      />
      <TiposDeCombo />
      {combos.length ? (
        <section className="card">
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t.lista.colunas.combo}</th>
                  <th>{t.lista.colunas.estagios}</th>
                  <th className="num">{t.lista.colunas.requisicoes}</th>
                  <th className="num">{t.lista.colunas.desvios}</th>
                  <th>{t.lista.colunas.ativo}</th>
                  <th>
                    <span className="sr-only">{comum.acoes}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link className="cell-main" href={`/combos/${encodeURIComponent(c.id)}`}>
                        <strong className="t-mono">{c.id}</strong>
                        <span>{[t.tipos[c.tipo].rotulo, c.descricao].filter(Boolean).join(' · ')}</span>
                      </Link>
                    </td>
                    <td>
                      <Trilho c={c} t={t.lista} />
                    </td>
                    <td className="num">{num(c.requisicoes24h)}</td>
                    <td className="num" title={t.lista.desviosDica}>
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
        <Vazio icone="workflow" titulo={t.lista.vazio.titulo} texto={t.lista.vazio.texto}>
          {podeEditar ? (
            <Link className="btn btn--primary" href="/combos/novo">
              <Icone nome="plus" />
              {t.novo}
            </Link>
          ) : null}
        </Vazio>
      )}
    </div>
  );
}
