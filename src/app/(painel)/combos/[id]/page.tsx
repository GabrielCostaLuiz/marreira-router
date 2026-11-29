import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { comboParaEditar, dadosDoConstrutor } from '@/server/painel/combos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCombos } from '@/i18n/combos';
import { textosDe } from '@/i18n/servidor';
import { ConstrutorDeCombo } from '../construtor';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ id }, t] = await Promise.all([params, textosDe(textosDosCombos)]);
  return { title: t.titulo(decodeURIComponent(id)) };
}

export default async function EditarCombo({ params }: Props) {
  const usuario = await exigirPermissao('painel.ver');
  const { id } = await params;
  const [combo, dados] = await Promise.all([comboParaEditar(decodeURIComponent(id)), dadosDoConstrutor(agoraDaRequisicao())]);
  if (!combo) notFound();
  // A chave do construtor muda com o combo salvo: depois de renomear ou salvar, ele remonta com o que está no banco.
  return <ConstrutorDeCombo key={JSON.stringify(combo.formulario)} dados={dados} inicial={combo.formulario} chavesQueUsam={combo.chaves} podeEditar={pode(usuario.papel, 'roteamento.editar')} />;
}
