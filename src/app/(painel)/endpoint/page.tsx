import { CabecalhoDaPagina } from '@/components/pecas';
import { exigirPermissao } from '@/server/auth/sessao';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ConteudoDoEndpoint } from './conteudo';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('endpoint');

export default async function Endpoint() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  await exigirPermissao('painel.ver');
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.endpoint} />
      <ConteudoDoEndpoint />
    </div>
  );
}
