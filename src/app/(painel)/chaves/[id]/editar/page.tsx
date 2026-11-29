import { notFound } from 'next/navigation';
import { CabecalhoDaPagina } from '@/components/pecas';
import { noFuso } from '@/lib/formato';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { obterFoto } from '@/server/foto';
import { chaveParaEditar, dadosDoFormulario } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { FormularioDaChave } from '../../formulario';
import { tituloDoCabecalho } from '../../../titulo';

export const generateMetadata = tituloDoCabecalho('editarChave');

export default async function EditarChave({ params }: { params: Promise<{ id: string }> }) {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('chaves.gerenciar');
  const chave = await chaveParaEditar((await params).id);
  if (!chave || chave.status !== 'active') notFound();
  const datas = noFuso((await obterFoto()).configuracao.prefs.tz);
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.editarChave} titulo={`Editar escopo de “${chave.nome}”`} />
      <FormularioDaChave
        dados={await dadosDoFormulario()}
        inicial={{ id: chave.id, nome: chave.nome, responsavel: chave.responsavel, escopo: chave.escopo, modelos: chave.modelos, limites: chave.limites, seguranca: chave.seguranca, expiraEm: chave.expiraEm ? datas.dataLonga(chave.expiraEm) : null }}
        enderecoDaApi={linkPublico('/v1')}
        usuarioAtual={usuario.nome}
      />
    </div>
  );
}
