// Esqueleto das Configurações: cabeçalho e abas de verdade e o corpo da aba pedida na URL (Geral, se nenhuma).
import { EsqueletoDeAbas, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { CABECALHOS } from '../cabecalhos';
import { ABAS } from './abas';
import { ESQUELETOS_DAS_ABAS } from './esqueletos';

export default function CarregandoConfiguracoes() {
  const abas = Object.keys(ABAS);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...CABECALHOS.configuracoes} />
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="geral"
        porValor={Object.fromEntries(
          abas.map((aba, i) => [
            aba,
            <>
              <EsqueletoDeAbas rotulo="Seções das configurações" abas={Object.values(ABAS)} ativa={i} />
              {ESQUELETOS_DAS_ABAS[aba]}
            </>,
          ]),
        )}
      />
    </TelaCarregando>
  );
}
