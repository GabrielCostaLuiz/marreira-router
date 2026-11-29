// Esqueleto do Endpoint: o conteúdo é fixo, então o carregamento já mostra a tela de verdade. Só a economia de tokens
// depende do banco.
import { TelaCarregando } from '@/components/esqueleto';
import { EsqueletoDaPoliticaDeCompressao } from '@/components/esqueleto-da-politica-de-compressao';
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
      <EsqueletoDaPoliticaDeCompressao nivel="instancia" />
    </TelaCarregando>
  );
}
