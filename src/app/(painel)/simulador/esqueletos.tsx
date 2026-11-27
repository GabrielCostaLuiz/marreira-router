// Esqueleto de cada aba do Simulador (Rota e Conversa de teste): o loading.tsx usa o da aba pedida na URL; as abas, o
// do destino enquanto o servidor responde.
import type { ReactNode } from 'react';
import { EsqueletoDeBotao, EsqueletoDeCampos, EsqueletoDeLinhas, Osso } from '@/components/esqueleto';

export const ESQUELETOS_DO_SIMULADOR: Record<string, ReactNode> = {
  rota: (
    <div className="sim-grid">
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Requisição de teste</h2>
            <p>O que o cliente mandaria.</p>
          </div>
        </div>
        <div className="card__body">
          <div className="form">
            <EsqueletoDeCampos campos={['Chave de API', { rotulo: 'Modelo pedido', dica: 2 }]} />
            <div className="form-grid">
              <EsqueletoDeCampos campos={['Cliente (User-Agent)', 'Tokens de entrada', 'Cabeçalho X-MR-Accounts', 'Cabeçalho X-MR-Session', { rotulo: 'IP do cliente', dica: 1 }]} />
            </div>
            <div className="row row-wrap">
              <Osso largura={110} altura={20} />
              <Osso largura={140} altura={20} />
            </div>
            <div className="stack-2">
              <span className="t-label">Exemplos prontos</span>
              <div className="chip-list">
                {[90, 120, 150, 110, 96, 130].map((l, i) => (
                  <Osso key={i} largura={l} altura={30} redondo />
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="card__foot card__foot--actions">
          <EsqueletoDeBotao largura={140} />
        </div>
      </section>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Resultado</h2>
            <p>
              <Osso largura="min(40ch, 80%)" />
            </p>
          </div>
        </div>
        <div className="card__body">
          <div className="stack-6">
            <Osso bloco altura={96} />
            <section className="stack-3">
              <h3 className="t-label">Passo a passo</h3>
              <EsqueletoDeLinhas quantidade={6} />
            </section>
            <Osso bloco altura={180} />
          </div>
        </div>
      </section>
    </div>
  ),
  conversa: (
    <div className="play-grid">
      <section className="card play">
        <div className="card__head">
          <div className="card__title">
            <h2>Conversa de teste</h2>
            <p>Passa pelo roteador de verdade, com a chave escolhida.</p>
          </div>
          <div className="row row-wrap play__alvo">
            <Osso largura={160} altura={32} redondo />
            <Osso largura={220} altura={32} redondo />
          </div>
        </div>
        <div className="card__body play__log">
          <Osso largura="70%" />
        </div>
        <div className="play__input">
          <span className="sk-campo grow" style={{ minHeight: 64 }} aria-hidden="true" />
          <EsqueletoDeBotao largura={110} />
        </div>
      </section>
      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Última resposta</h2>
            <p>O que o roteador anotou desta requisição.</p>
          </div>
        </div>
        <div className="card__body">
          <Osso bloco altura={194} />
        </div>
      </section>
    </div>
  ),
};
