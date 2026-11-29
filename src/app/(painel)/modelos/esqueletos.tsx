// Esqueleto de cada aba de Modelos: o loading.tsx usa o da aba pedida na URL; as abas, o do destino enquanto o
// servidor responde. Texto fixo (cabeçalho de coluna, rótulo do cartão) no idioma de quem pediu, por isso é função.
import type { ReactNode } from 'react';
import { EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import type { TextosDosModelos } from '@/i18n/pt/modelos';

function CartaoDeVirtual({ t }: { t: TextosDosModelos['virtuais']['cartao'] }) {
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
          {[t.entrega, t.alvos].map((r) => (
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

export function esqueletosDeModelos(t: TextosDosModelos): Record<string, ReactNode> {
  const col = t.catalogo.colunas;
  return {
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
              colunas={[col.modelo, col.familia, { rotulo: col.contexto, num: true }, { rotulo: col.entrada, num: true }, { rotulo: col.saida, num: true }, col.capacidades, col.servidoPor]}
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
        <CartaoDeVirtual t={t.virtuais.cartao} />
        <CartaoDeVirtual t={t.virtuais.cartao} />
      </div>
    ),
  };
}
