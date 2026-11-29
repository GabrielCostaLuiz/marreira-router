import { CabecalhoDaPagina } from '@/components/pecas';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoFormulario } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { FormularioDaChave } from '../formulario';
import { tituloDoCabecalho } from '../../titulo';

export const generateMetadata = tituloDoCabecalho('novaChave');

export default async function NovaChave() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('chaves.gerenciar');
  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.novaChave}
      />
      <FormularioDaChave dados={await dadosDoFormulario()} inicial={null} enderecoDaApi={linkPublico('/v1')} usuarioAtual={usuario.nome} />
    </div>
  );
}
