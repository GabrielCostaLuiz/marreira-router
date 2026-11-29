// Esqueleto de "Editar escopo": o nome da chave vem do banco (osso); o formulário é o mesmo da chave nova.
import { EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { EsqueletoDoFormularioDaChave } from '../../esqueleto-do-formulario';

export default async function CarregandoEditarChave() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho sobretitulo={cabecalhos.editarChave.sobretitulo} descricao={cabecalhos.editarChave.descricao} />
      <EsqueletoDoFormularioDaChave />
    </TelaCarregando>
  );
}
