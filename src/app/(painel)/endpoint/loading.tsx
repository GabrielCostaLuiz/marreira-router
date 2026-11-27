// Esqueleto do Endpoint: o conteúdo é todo fixo, então o carregamento já mostra a tela de verdade.
import { TelaCarregando } from '@/components/esqueleto';
import { CabecalhoDaPagina } from '@/components/pecas';
import { CABECALHOS } from '../cabecalhos';
import { ConteudoDoEndpoint } from './conteudo';

export default function CarregandoEndpoint() {
  return (
    <TelaCarregando>
      <CabecalhoDaPagina {...CABECALHOS.endpoint} />
      <ConteudoDoEndpoint />
    </TelaCarregando>
  );
}
