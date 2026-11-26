import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CabecalhoDaPagina } from '@/components/pecas';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { chaveParaEditar, dadosDoFormulario } from '@/server/painel/chaves';
import { FormularioDaChave } from '../../formulario';

export const metadata: Metadata = { title: 'Editar escopo da chave' };

export default async function EditarChave({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await exigirPermissao('chaves.gerenciar');
  const chave = await chaveParaEditar((await params).id);
  if (!chave || chave.status !== 'active') notFound();
  return (
    <div className="stack-6">
      <CabecalhoDaPagina sobretitulo="Acesso · Chaves de API" titulo={`Editar escopo de “${chave.nome}”`} descricao="O valor da chave não muda: só o que ela alcança, os limites e a validade." />
      <FormularioDaChave
        dados={await dadosDoFormulario()}
        inicial={{ id: chave.id, nome: chave.nome, responsavel: chave.responsavel, escopo: chave.escopo, modelos: chave.modelos, limites: chave.limites, seguranca: chave.seguranca, expiraEm: chave.expiraEm?.toISOString() ?? null }}
        enderecoDaApi={linkPublico('/v1')}
        usuarioAtual={usuario.nome}
      />
    </div>
  );
}
