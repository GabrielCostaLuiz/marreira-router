// Esqueleto do construtor de combo (novo e editar): a linha de estágios com um estágio e a lateral com identificação,
// prévia, economia de tokens e "Como chamar". Os títulos são os de verdade; o estágio, que depende dos provedores, é um bloco.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, EsqueletoDeCampos, Osso, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoDaPoliticaDeCompressao } from '@/components/esqueleto-da-politica-de-compressao';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDosCombos } from '@/i18n/combos';
import { textosComuns } from '@/i18n/comum';
import { textosDe } from '@/i18n/servidor';

export async function EsqueletoDoConstrutor({ novo }: { novo?: boolean }) {
  const [cabecalhos, t, c] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosCombos), textosDe(textosComuns)]);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.combo} titulo={novo ? cabecalhos.combo.titulo : undefined} acoes={<EsqueletoDeBotao largura={158} />} />
      <div className="grid-main-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.linhaDeEstagios.titulo}</h2>
              <p>{t.linhaDeEstagios.texto}</p>
            </div>
          </div>
          <div className="card__body">
            <div className="line-entry">
              <Osso largura={22} altura={22} redondo />
              <span className="t-label">{t.linhaDeEstagios.pedidoChega}</span>
              <Osso largura="16ch" />
            </div>
            {/* A altura do estágio recém-criado (modelo, contas e os ajustes recolhidos), medida na tela. */}
            <Osso bloco altura={420} />
            <EsqueletoDeBotao largura={170} />
            <div className="line-end">
              <Osso largura={22} altura={22} redondo />
              <div>
                <strong>{t.linhaDeEstagios.semSaida}</strong>
                <p className="t-sm t-muted">
                  <Osso largura="90%" />
                </p>
              </div>
            </div>
          </div>
        </section>
        <aside className="stack">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.identificacao.titulo}</h2>
              </div>
            </div>
            <div className="card__body">
              <div className="form">
                <EsqueletoDeCampos campos={[{ rotulo: c.nome, dica: 1 }, { rotulo: c.descricao, area: true }]} />
                <Osso largura="70%" altura={28} />
              </div>
            </div>
          </section>
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.previa.titulo}</h2>
                <p>{t.previa.texto}</p>
              </div>
            </div>
            <div className="card__body">
              <Osso bloco altura={58} />
            </div>
          </section>
          <EsqueletoDaPoliticaDeCompressao nivel="combo" />
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.comoChamar.titulo}</h2>
              </div>
            </div>
            <div className="card__body">
              <Osso bloco altura={163} />
              <p className="t-xs t-faint">
                <Osso largura="90%" />
                <br />
                <Osso largura="50%" />
              </p>
            </div>
          </section>
        </aside>
      </div>
    </TelaCarregando>
  );
}
