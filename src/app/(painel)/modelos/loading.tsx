// Esqueleto de Modelos: o cabeçalho com os botões da aba (a busca nos provedores sempre; "Novo modelo virtual" só na
// aba Modelos virtuais), as abas com a contagem em osso e o corpo da aba pedida na URL (Catálogo, se nenhuma).
import { EsqueletoDeAbas, EsqueletoDeBotao, EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDosModelos } from '@/i18n/modelos';
import { textosDe } from '@/i18n/servidor';
import { esqueletosDeModelos } from './esqueletos';

const ABAS = ['catalogo', 'virtuais'];
/** Larguras medidas dos botões do cabeçalho ("Buscar nos provedores" e "Novo modelo virtual", em pt-BR). */
const BUSCAR = 220;
const NOVO_VIRTUAL = 201;

export default async function CarregandoModelos() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosModelos)]);
  const esqueletos = esqueletosDeModelos(t);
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
              <EsqueletoDeAbas rotulo={t.abas.rotulo} abas={[t.abas.catalogo, t.abas.virtuais]} ativa={i} comContagem />
              {esqueletos[aba]}
            </>,
          ]),
        )}
      />
    </TelaCarregando>
  );
}
