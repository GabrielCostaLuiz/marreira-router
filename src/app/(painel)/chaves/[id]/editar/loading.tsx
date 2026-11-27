// Esqueleto de "Editar escopo": o nome da chave vem do banco (osso); o formulário é o mesmo da chave nova.
import { EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { CABECALHOS } from '../../../cabecalhos';
import { EsqueletoDoFormularioDaChave } from '../../esqueleto-do-formulario';

export default function CarregandoEditarChave() {
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho sobretitulo={CABECALHOS.editarChave.sobretitulo} descricao={CABECALHOS.editarChave.descricao} />
      <EsqueletoDoFormularioDaChave />
    </TelaCarregando>
  );
}
