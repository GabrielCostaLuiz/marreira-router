import { CabecalhoDaPagina } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { obterFoto } from '@/server/foto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ConteudoDoEndpoint } from './conteudo';
import { EconomiaDeTokens } from './economia';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('endpoint');

export default async function Endpoint() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('painel.ver');
  const { configuracao } = await obterFoto();
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.endpoint} />
      <ConteudoDoEndpoint />
      <EconomiaDeTokens key={JSON.stringify(configuracao.compressao)} inicial={configuracao.compressao} podeEditar={pode(usuario.papel, 'configuracoes.editar')} />
    </div>
  );
}
