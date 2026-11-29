// Esqueleto de "Nova chave de API": o cabeçalho de verdade e o formulário em osso.
import { EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { EsqueletoDoFormularioDaChave } from '../esqueleto-do-formulario';

export default async function CarregandoNovaChave() {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho {...cabecalhos.novaChave} />
      <EsqueletoDoFormularioDaChave />
    </TelaCarregando>
  );
}
