// Esqueleto de "Nova chave de API": o cabeçalho de verdade e o formulário em osso.
import { EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { CABECALHOS } from '../../cabecalhos';
import { EsqueletoDoFormularioDaChave } from '../esqueleto-do-formulario';

export default function CarregandoNovaChave() {
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...CABECALHOS.novaChave} />
      <EsqueletoDoFormularioDaChave />
    </TelaCarregando>
  );
}
