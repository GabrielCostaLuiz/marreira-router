import { CabecalhoDaPagina } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { obterFoto } from '@/server/foto';
import { periodoDaUrl } from '@/lib/periodos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { ConteudoDoEndpoint } from './conteudo';
import { EconomiaDeTokens } from './economia';
import { CartaoDoTrafego } from './trafego';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('endpoint');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Endpoint({ searchParams }: Props) {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('painel.ver');
  const { configuracao } = await obterFoto();
  const periodo = periodoDaUrl((await searchParams).periodo);
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.endpoint} />
      <ConteudoDoEndpoint depoisDoEndereco={<CartaoDoTrafego periodo={periodo} agora={agoraDaRequisicao()} />} />
      <EconomiaDeTokens key={JSON.stringify(configuracao.compressao)} inicial={configuracao.compressao} podeEditar={pode(usuario.papel, 'configuracoes.editar')} />
    </div>
  );
}
