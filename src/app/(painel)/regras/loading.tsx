// Esqueleto de Regras: a fila numerada, cada regra com nome, a linha SE/ENTÃO e o rodapé de ações.
import { EsqueletoDeBotao, EsqueletoDeCabecalho, Osso, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasRegras } from '@/i18n/regras';
import { textosDe } from '@/i18n/servidor';

export default async function CarregandoRegras() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasRegras)]);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho
        {...cabecalhos.regras}
        acoes={
          <>
            <EsqueletoDeBotao largura={198} />
            <EsqueletoDeBotao largura={139} />
          </>
        }
      />
      <ol className="rules">
        {[0, 1, 2].map((i) => (
          <li key={i} className="rule">
            <span className="rule__n">{i + 1}</span>
            <div className="rule__card">
              <div className="rule__head">
                <div className="grow">
                  <strong>
                    <Osso largura="24ch" />
                  </strong>
                </div>
                <Osso largura={40} altura={24} redondo />
              </div>
              <div className="rule__logic">
                <span className="rule__kw">{t.logica.se}</span>
                <Osso largura={180} altura={28} redondo />
                <Osso largura={140} altura={28} redondo />
              </div>
              <div className="rule__logic">
                <span className="rule__kw rule__kw--then">{t.logica.entao}</span>
                <Osso largura={200} altura={28} redondo />
              </div>
              <div className="rule__foot">
                <Osso largura={160} altura={32} redondo />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </TelaCarregando>
  );
}
