import { notFound } from 'next/navigation';
import { CabecalhoDaPagina } from '@/components/pecas';
import { linkPublico } from '@/lib/url';
import { exigirPermissao } from '@/server/auth/sessao';
import { obterFoto } from '@/server/foto';
import { chaveParaEditar, dadosDoFormulario } from '@/server/painel/chaves';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasChaves } from '@/i18n/chaves';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import { FormularioDaChave } from '../../formulario';
import { tituloDoCabecalho } from '../../../titulo';

export const generateMetadata = tituloDoCabecalho('editarChave');

export default async function EditarChave({ params }: { params: Promise<{ id: string }> }) {
  const [cabecalhos, t, { noFuso }] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasChaves), formatoDoPedido()]);
  const usuario = await exigirPermissao('chaves.gerenciar');
  const chave = await chaveParaEditar((await params).id);
  if (!chave || chave.status !== 'active') notFound();
  const datas = noFuso((await obterFoto()).configuracao.prefs.tz);
  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.editarChave} titulo={t.editar.titulo(chave.nome)} />
      <FormularioDaChave
        dados={await dadosDoFormulario()}
        inicial={{ id: chave.id, nome: chave.nome, responsavel: chave.responsavel, escopo: chave.escopo, modelos: chave.modelos, limites: chave.limites, seguranca: chave.seguranca, expiraEm: chave.expiraEm ? datas.dataLonga(chave.expiraEm) : null }}
        enderecoDaApi={linkPublico('/v1')}
        usuarioAtual={usuario.nome}
      />
    </div>
  );
}
