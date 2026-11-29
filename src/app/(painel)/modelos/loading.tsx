// Esqueleto de Modelos: o cabeçalho com os botões da aba (a busca nos provedores sempre; "Novo modelo virtual" só na
// aba Modelos virtuais), as abas com a contagem em osso e o corpo da aba pedida na URL (Catálogo, se nenhuma).
import { EsqueletoDeAbas, EsqueletoDeBotao, EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ESQUELETOS_DE_MODELOS } from './esqueletos';

const ABAS = ['catalogo', 'virtuais'];
/** Larguras medidas dos botões do cabeçalho ("Buscar nos provedores" e "Novo modelo virtual"). */
const BUSCAR = 220;
const NOVO_VIRTUAL = 201;

export default async function CarregandoModelos() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="catalogo"
        porValor={Object.fromEntries(
          ABAS.map((aba, i) => [
            aba,
            <>
              <EsqueletoDeCabecalho
                {...cabecalhos.modelos}
                acoes={
                  <>
                    <EsqueletoDeBotao largura={BUSCAR} />
                    {aba === 'virtuais' ? <EsqueletoDeBotao largura={NOVO_VIRTUAL} /> : null}
                  </>
                }
              />
              <EsqueletoDeAbas rotulo="Seções de modelos" abas={['Catálogo', 'Modelos virtuais']} ativa={i} comContagem />
              {ESQUELETOS_DE_MODELOS[aba]}
            </>,
          ]),
        )}
      />
    </TelaCarregando>
  );
}
