// Corpo do esqueleto da Visão geral (tudo abaixo do cabeçalho): o loading.tsx usa, e a troca de período também,
// enquanto o servidor recalcula. Mesma grade da página: 6 leituras, principal + lateral, mapa, 2 cartões, últimos pedidos.
import { EsqueletoDeBotao, EsqueletoDeLeituras, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import { PERIODOS, type Periodo } from '@/server/painel/visao-geral';
import { Atalhos } from './atalhos';
import { CartaoDoMapa } from './mapa-cartao';

export function EsqueletoDoCorpoDaVisaoGeral({ periodo = '24h' }: { periodo?: Periodo }) {
  const { rotulo, nome } = PERIODOS[periodo];
  return (
    <>
        <EsqueletoDeLeituras
          leituras={[
            { rotulo: `Requisições · ${rotulo}`, icone: 'activity', spark: true },
            { rotulo: 'Entregues com sucesso', icone: 'check', spark: true },
            { rotulo: 'Latência p95', icone: 'clock', spark: true },
            { rotulo: `Tokens · ${rotulo}`, icone: 'zap', spark: true },
            { rotulo: `Custo variável · ${rotulo}`, icone: 'dollar', spark: true },
            { rotulo: 'Contas conectadas', icone: 'plug' },
          ]}
        />

        <div className="grid-main-side">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>O que pede você agora</h2>
                <p>
                  <Osso largura="min(44ch, 90%)" />
                </p>
              </div>
            </div>
            <div className="card__body">
              <ul className="todo">
                {[0, 1, 2].map((i) => (
                  <li key={i}>
                    <Osso largura={38} altura={38} redondo />
                    <div className="grow">
                      <strong>
                        <Osso largura="34%" />
                      </strong>
                      <p className="acc-err">
                        <Osso largura="72%" />
                      </p>
                    </div>
                    <EsqueletoDeBotao pequeno largura={88} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
          <Atalhos />
        </div>

        <CartaoDoMapa>
          <Osso bloco altura={380} />
        </CartaoDoMapa>

        <div className="grid-2">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Cotas que acabam primeiro</h2>
                <p>Contas com mais uso na janela atual.</p>
              </div>
              <EsqueletoDeBotao pequeno largura={78} />
            </div>
            <div className="card__body">
              <ul className="quota-list">
                {[0, 1, 2, 3, 4].map((i) => (
                  <li key={i}>
                    <span className="quota-row">
                      <Osso largura={34} altura={34} redondo />
                      <span className="cell-main">
                        <Osso largura="12ch" />
                        <Osso largura="16ch" />
                      </span>
                      <span className="meter">
                        <Osso largura="60%" />
                        <Osso bloco altura={8} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Quanto o roteador poupou</h2>
                <p>Pelo preço de referência de cada modelo, {nome}.</p>
              </div>
            </div>
            <div className="card__body">
              <div className="savings">
                <div>
                  <span className="t-label">Se fosse tudo por API</span>
                  <strong className="t-display">
                    <Osso largura="6ch" />
                  </strong>
                </div>
                <div>
                  <span className="t-label">Custo variável real</span>
                  <strong className="t-display">
                    <Osso largura="5ch" />
                  </strong>
                </div>
              </div>
              <div className="hbars">
                {['Assinaturas no lugar de API', 'Contas grátis', 'Modelos locais'].map((rotulo) => (
                  <div key={rotulo} className="hbar">
                    <div className="hbar__label">{rotulo}</div>
                    <div className="hbar__track" />
                    <div className="hbar__value">
                      <Osso largura="5ch" />
                    </div>
                  </div>
                ))}
              </div>
              <p className="t-xs t-faint">
                <Osso largura="94%" />
                <br />
                <Osso largura="62%" />
              </p>
            </div>
          </section>
        </div>

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Últimos pedidos</h2>
              <p>Com a rota que cada um tomou.</p>
            </div>
            <EsqueletoDeBotao pequeno largura={98} />
          </div>
          <div className="card__body card__body--flush table-wrap">
            <EsqueletoDeTabela semEnvelope colunas={['Hora', 'Cliente', 'Pedido → rota', 'Status', { rotulo: 'Latência', num: true }]} linhas={8} />
          </div>
        </section>
    </>
  );
}
