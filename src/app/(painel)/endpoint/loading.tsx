// Esqueleto do Endpoint: o conteúdo é todo fixo, então o carregamento já mostra a tela de verdade.
import { TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ConteudoDoEndpoint } from './conteudo';

export default async function CarregandoEndpoint() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...cabecalhos.endpoint} />
      <ConteudoDoEndpoint />
    </TelaCarregando>
  );
}
