// Esqueleto de cada aba de Modelos: o loading.tsx usa o da aba pedida na URL; as abas, o do destino enquanto o
// servidor responde.
import type { ReactNode } from 'react';
import { EsqueletoDeTabela, Osso } from '@/components/esqueleto';

function CartaoDeVirtual() {
  return (
    <div className="card">
      <div className="card__head">
        <div className="card__title">
          <h3>
            <Osso largura="10ch" />
          </h3>
          <p>
            <Osso largura="24ch" />
          </p>
        </div>
      </div>
      <div className="card__body">
        <dl className="kv kv--compact">
          {['Entrega', 'Alvos'].map((r) => (
            <div key={r} className="kv-par">
              <dt>{r}</dt>
              <dd>
                <Osso largura="60%" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export const ESQUELETOS_DE_MODELOS: Record<string, ReactNode> = {
  catalogo: (
    <div className="stack-4">
      <div className="filters" aria-hidden="true">
        <span className="input-affix grow">
          <span className="sk-campo sk-campo--pilula" />
        </span>
        <span className="select sk-campo" />
        <Osso largura={110} altura={20} />
      </div>
      <section className="card">
        <div className="card__body card__body--flush table-wrap">
          <EsqueletoDeTabela
            semEnvelope
            classe="table table--modelos"
            linhas={8}
            colunas={['Modelo', 'Família', { rotulo: 'Contexto', num: true }, { rotulo: 'Entrada / 1M', num: true }, { rotulo: 'Saída / 1M', num: true }, 'Capacidades', 'Servido por (contas atendendo)']}
            celula={(c) =>
              c === 0 ? (
                <span className="cell-main">
                  <Osso largura="14ch" />
                  <Osso largura="18ch" />
                </span>
              ) : c === 5 ? (
                <span className="chip-list">
                  <Osso largura={64} altura={22} redondo />
                  <Osso largura={52} altura={22} redondo />
                </span>
              ) : null
            }
          />
        </div>
        <div className="card__foot">
          <Osso largura="min(46ch, 80%)" />
        </div>
      </section>
    </div>
  ),
  virtuais: (
    <div className="grid-2">
      <CartaoDeVirtual />
      <CartaoDeVirtual />
    </div>
  ),
};
