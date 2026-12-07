// Corpo do esqueleto da Visão geral (tudo abaixo do cabeçalho): o loading.tsx usa, e a troca de período também,
// enquanto o servidor recalcula. Mesma grade da página: 6 leituras, principal + lateral, mapa, 2 cartões, últimos pedidos.
import { EsqueletoDeBotao, EsqueletoDeLeituras, EsqueletoDeTabela, Osso } from '@/components/esqueleto';
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDoInicio } from '@/i18n/inicio';
import { textosDe } from '@/i18n/servidor';
import type { Periodo } from '@/lib/periodos';
import { Atalhos } from './atalhos';
import { CartaoDoMapa } from './mapa-cartao';

export async function EsqueletoDoCorpoDaVisaoGeral({ periodo = '24h' }: { periodo?: Periodo }) {
  const [t, est] = await Promise.all([textosDe(textosDoInicio), textosDe(textosDasEstatisticas)]);
  const { rotulo, nome } = est.periodos[periodo];
  const col = t.pedidos.colunas;
  return (
    <>
        <EsqueletoDeLeituras
          leituras={[
            { rotulo: `${est.leituras.requisicoes} · ${rotulo}`, icone: 'activity', spark: true },
            { rotulo: est.leituras.sucesso, icone: 'check', spark: true },
            { rotulo: est.leituras.latencia, icone: 'clock', spark: true },
            { rotulo: `${est.leituras.tokens} · ${rotulo}`, icone: 'zap', spark: true },
            { rotulo: `${est.leituras.custo} · ${rotulo}`, icone: 'dollar', spark: true },
            { rotulo: t.leituras.contas, icone: 'plug' },
          ]}
        />

        <div className="grid-main-side">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.atencao.titulo}</h2>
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
                <h2>{t.cotas.titulo}</h2>
                <p>{t.cotas.texto}</p>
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
                <h2>{t.poupou.titulo}</h2>
                <p>{t.poupou.texto(nome)}</p>
              </div>
            </div>
            <div className="card__body">
              <div className="savings">
                <div>
                  <span className="t-label">{t.poupou.seFosseApi}</span>
                  <strong className="t-display">
                    <Osso largura="6ch" />
                  </strong>
                </div>
                <div>
                  <span className="t-label">{t.poupou.custoReal}</span>
                  <strong className="t-display">
                    <Osso largura="5ch" />
                  </strong>
                </div>
              </div>
              <div className="hbars">
                {Object.values(t.poupou.fontes).map((rotulo) => (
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
              <h2>{t.pedidos.titulo}</h2>
              <p>{t.pedidos.texto}</p>
            </div>
            <EsqueletoDeBotao pequeno largura={98} />
          </div>
          <div className="card__body card__body--flush table-wrap">
            <EsqueletoDeTabela semEnvelope colunas={[col.hora, col.cliente, col.rota, col.status, { rotulo: col.latencia, num: true }]} linhas={8} />
          </div>
        </section>
    </>
  );
}
