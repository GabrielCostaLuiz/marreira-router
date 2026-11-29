import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDoConstrutor } from '@/server/painel/combos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { ConstrutorDeCombo } from '../construtor';
import { tituloDoCabecalho } from '../../titulo';

export const generateMetadata = tituloDoCabecalho('combo');

export default async function NovoCombo() {
  await exigirPermissao('roteamento.editar');
  const dados = await dadosDoConstrutor(agoraDaRequisicao());
  return <ConstrutorDeCombo dados={dados} inicial={null} chavesQueUsam={[]} podeEditar />;
}
