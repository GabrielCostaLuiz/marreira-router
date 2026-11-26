import type { Metadata } from 'next';
import { CabecalhoDaPagina } from '@/components/pecas';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoFormulario } from '@/server/painel/chaves';
import { FormularioDaChave } from '../formulario';

export const metadata: Metadata = { title: 'Nova chave de API' };

export default async function NovaChave() {
  const usuario = await exigirPermissao('chaves.gerenciar');
  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Acesso · Chaves de API"
        titulo="Nova chave de API"
        descricao="Escolha, provedor por provedor, quais contas esta chave alcança. O resumo ao lado mostra o alcance real enquanto você marca."
      />
      <FormularioDaChave dados={await dadosDoFormulario()} inicial={null} enderecoDaApi={linkPublico('/v1')} usuarioAtual={usuario.nome} />
    </div>
  );
}
