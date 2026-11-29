// Esqueleto de cada aba das Configurações. O `loading.tsx` usa o da aba pedida na URL; as abas usam o do destino
// enquanto o servidor responde (trocar de aba só muda a busca, e aí o Next não mostra o loading.tsx). O texto fixo é o
// MESMO da página: sai do dicionário (`t`), que quem chama já leu no idioma do pedido.
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import type { TextosDasConfiguracoes } from '@/i18n/pt/configuracoes';
import { PapeisDaEquipe } from './papeis';

function CartaoDeFormulario({ titulo, descricao, children, botao }: { titulo: string; descricao: string; children: ReactNode; botao: number }) {
  return (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>{titulo}</h2>
          <p>{descricao}</p>
        </div>
      </div>
      <div className="card__body">{children}</div>
      <div className="card__foot card__foot--actions">
        <EsqueletoDeBotao largura={botao} />
      </div>
    </section>
  );
}

const PESSOA = (
  <span className="row-2">
    <Osso largura={36} altura={36} redondo />
    <span className="cell-main">
      <Osso largura="12ch" />
      <Osso largura="18ch" />
    </span>
  </span>
);

export function esqueletosDasAbas(t: TextosDasConfiguracoes): Record<string, ReactNode> {
  return {
    geral: (
      <CartaoDeFormulario titulo={t.geral.titulo} descricao={t.geral.texto} botao={100}>
        <div className="form-grid">
          <EsqueletoDeCampos
            campos={[
              { rotulo: t.geral.fuso, dica: 1 },
              { rotulo: t.geral.retencao, dica: 2 },
              { rotulo: t.geral.trava, dica: 2 },
              { rotulo: t.geral.idioma, dica: 2 },
            ]}
          />
        </div>
      </CartaoDeFormulario>
    ),
    padroes: (
      <CartaoDeFormulario titulo={t.padroes.titulo} descricao={t.padroes.texto} botao={150}>
        <div className="form-grid">
          <EsqueletoDeCampos
            campos={[
              { rotulo: t.padroes.estrategia, dica: 2 },
              { rotulo: t.padroes.tempoLimite, dica: 2 },
              { rotulo: t.padroes.espera, dica: 3 },
              { rotulo: t.padroes.sinalDeVida, dica: 2 },
            ]}
          />
        </div>
      </CartaoDeFormulario>
    ),
    equipe: (
      <>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.equipe.titulo}</h2>
              <p>{t.equipe.texto}</p>
            </div>
            <EsqueletoDeBotao pequeno largura={110} />
          </div>
          <div className="card__body card__body--flush">
            <EsqueletoDeTabela
              linhas={3}
              colunas={[t.equipe.colunas.pessoa, t.equipe.colunas.papel, t.equipe.colunas.duasEtapas, t.equipe.colunas.ultimoAcesso, { rotulo: '', acoes: true }]}
              celula={(c) => (c === 0 ? PESSOA : null)}
            />
          </div>
        </section>
        <PapeisDaEquipe />
      </>
    ),
    importar: (
      <CartaoDeFormulario titulo={t.importar.titulo} descricao={t.importar.texto} botao={140}>
        <EsqueletoDeCampos campos={[{ rotulo: t.importar.arquivo, dica: 3 }]} />
      </CartaoDeFormulario>
    ),
    auditoria: (
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.auditoria.titulo}</h2>
            <p>{t.auditoria.texto}</p>
          </div>
          <EsqueletoDeBotao pequeno largura={130} />
        </div>
        <div className="card__body card__body--flush">
          <div className="filters auditoria-filtros" aria-hidden="true">
            <EsqueletoDeCampos campos={[t.auditoria.assunto, t.auditoria.quem]} />
            <EsqueletoDeBotao largura={100} />
          </div>
          <EsqueletoDeTabela
            linhas={8}
            colunas={[t.auditoria.colunas.quando, t.auditoria.colunas.quem, t.auditoria.colunas.oQue, t.auditoria.colunas.detalhe, 'IP']}
            celula={(c) =>
              c === 2 ? (
                <span className="cell-main">
                  <Osso largura="16ch" />
                  <Osso largura="12ch" />
                </span>
              ) : null
            }
          />
        </div>
      </section>
    ),
    sobre: (
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.sobre.titulo}</h2>
          </div>
        </div>
        <div className="card__body">
          <dl className="kv">
            {[t.sobre.versao, t.sobre.noAr, t.sobre.dados, t.sobre.telemetria].map((r) => (
              <div key={r} className="kv-par">
                <dt>{r}</dt>
                <dd>
                  <Osso largura="60%" />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    ),
  };
}
