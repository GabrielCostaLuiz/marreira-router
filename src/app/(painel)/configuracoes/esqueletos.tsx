// Esqueleto de cada aba das Configurações. O `loading.tsx` usa o da aba pedida na URL; as abas usam o do destino
// enquanto o servidor responde (trocar de aba só muda a busca, e aí o Next não mostra o loading.tsx).
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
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

export const ESQUELETOS_DAS_ABAS: Record<string, ReactNode> = {
  geral: (
    <CartaoDeFormulario titulo="Geral" descricao="Valem para a instância inteira, para todo mundo da equipe." botao={100}>
      <div className="form-grid">
        <EsqueletoDeCampos
          campos={[
            { rotulo: 'Fuso horário', dica: 1 },
            { rotulo: 'Guardar o registro de requisições por (dias)', dica: 2 },
            { rotulo: 'Travar a conta do painel depois de (senhas erradas)', dica: 2 },
          ]}
        />
      </div>
    </CartaoDeFormulario>
  ),
  padroes: (
    <CartaoDeFormulario titulo="Padrões de roteamento" descricao="Valem para provedores e estágios que não definem os próprios." botao={150}>
      <div className="form-grid">
        <EsqueletoDeCampos
          campos={[
            { rotulo: 'Estratégia padrão', dica: 2 },
            { rotulo: 'Tempo limite (s)', dica: 2 },
            { rotulo: 'Espera máxima de uma conta (min)', dica: 3 },
            { rotulo: 'Sinal de vida no stream (s)', dica: 2 },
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
            <h2>Equipe</h2>
            <p>Quem entra no painel e o que pode fazer.</p>
          </div>
          <EsqueletoDeBotao pequeno largura={110} />
        </div>
        <div className="card__body card__body--flush">
          <EsqueletoDeTabela linhas={3} colunas={['Pessoa', 'Papel', 'Duas etapas', 'Último acesso', { rotulo: '', acoes: true }]} celula={(c) => (c === 0 ? PESSOA : null)} />
        </div>
      </section>
      <PapeisDaEquipe />
    </>
  ),
  importar: (
    <CartaoDeFormulario
      titulo="Importar do 9router"
      descricao="Provedores, contas e combos de um 9router entram aqui. Primeiro uma prévia; nada muda até você confirmar."
      botao={140}
    >
      <EsqueletoDeCampos campos={[{ rotulo: 'Banco do 9router (data.sqlite)', dica: 3 }]} />
    </CartaoDeFormulario>
  ),
  auditoria: (
    <section className="card">
      <div className="card__head">
        <div className="card__title">
          <h2>Registro de auditoria</h2>
          <p>Toda mudança de configuração e toda entrada no painel, com quem, quando e de onde. Não pode ser apagado pelo painel.</p>
        </div>
        <EsqueletoDeBotao pequeno largura={130} />
      </div>
      <div className="card__body card__body--flush">
        <div className="filters auditoria-filtros" aria-hidden="true">
          <EsqueletoDeCampos campos={['Assunto', 'Quem']} />
          <EsqueletoDeBotao largura={100} />
        </div>
        <EsqueletoDeTabela
          linhas={8}
          colunas={['Quando', 'Quem', 'O que', 'Detalhe', 'IP']}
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
          <h2>Sobre esta instância</h2>
        </div>
      </div>
      <div className="card__body">
        <dl className="kv">
          {['Versão', 'No ar há', 'Dados', 'Telemetria'].map((r) => (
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
