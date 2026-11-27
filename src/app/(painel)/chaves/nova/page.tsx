import type { Metadata } from 'next';
import { CabecalhoDaPagina } from '@/components/pecas';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoFormulario } from '@/server/painel/chaves';
import { CABECALHOS } from '../../cabecalhos';
import { FormularioDaChave } from '../formulario';

export const metadata: Metadata = { title: 'Nova chave de API' };

export default async function NovaChave() {
  const usuario = await exigirPermissao('chaves.gerenciar');
  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...CABECALHOS.novaChave}
      />
      <FormularioDaChave dados={await dadosDoFormulario()} inicial={null} enderecoDaApi={linkPublico('/v1')} usuarioAtual={usuario.nome} />
    </div>
  );
}
