// Esqueleto de Modelos: abas com a contagem em osso e o corpo da aba pedida na URL (Catálogo, se nenhuma).
import { EsqueletoDeAbas, EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { CABECALHOS } from '../cabecalhos';
import { ESQUELETOS_DE_MODELOS } from './esqueletos';

const ABAS = ['catalogo', 'virtuais'];

export default function CarregandoModelos() {
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...CABECALHOS.modelos} />
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="catalogo"
        porValor={Object.fromEntries(
          ABAS.map((aba, i) => [
            aba,
            <>
              <EsqueletoDeAbas rotulo="Seções de modelos" abas={['Catálogo', 'Modelos virtuais']} ativa={i} comContagem />
              {ESQUELETOS_DE_MODELOS[aba]}
            </>,
          ]),
        )}
      />
    </TelaCarregando>
  );
}
