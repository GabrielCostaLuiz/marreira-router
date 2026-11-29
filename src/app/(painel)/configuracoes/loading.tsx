// Esqueleto das Configurações: cabeçalho e abas de verdade e o corpo da aba pedida na URL (Geral, se nenhuma).
import { EsqueletoDeAbas, TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { textosDe } from '@/i18n/servidor';
import { ABAS } from './abas';
import { esqueletosDasAbas } from './esqueletos';

export default async function CarregandoConfiguracoes() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasConfiguracoes)]);
  const esqueletos = esqueletosDasAbas(t);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.configuracoes} />
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="geral"
        porValor={Object.fromEntries(
          ABAS.map((aba, i) => [
            aba,
            <>
              <EsqueletoDeAbas rotulo={t.abas.rotulo} abas={ABAS.map((a) => t.abas.nomes[a])} ativa={i} />
              {esqueletos[aba]}
            </>,
          ]),
        )}
      />
    </TelaCarregando>
  );
}
