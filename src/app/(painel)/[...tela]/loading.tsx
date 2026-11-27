// Esqueleto da tela provisória (subcaminho sem página própria): cabeçalho e o cartão do aviso.
import { EsqueletoDeCabecalho, Osso, TelaCarregando } from '@/components/esqueleto';

export default function CarregandoTelaProvisoria() {
  return (
    <TelaCarregando>
      <EsqueletoDeCabecalho sobretitulo=" " />
      <div className="card">
        <Osso bloco altura={194} />
      </div>
    </TelaCarregando>
  );
}
