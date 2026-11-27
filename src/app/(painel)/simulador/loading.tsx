// Esqueleto do Simulador: abas e o corpo da aba pedida na URL (Rota, se nenhuma).
import { EsqueletoDeAbas, EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { CABECALHOS } from '../cabecalhos';
import { ESQUELETOS_DO_SIMULADOR } from './esqueletos';

const ABAS = [
  <>
    <Icone nome="route" />
    Rota
  </>,
  <>
    <Icone nome="message" />
    Conversa de teste
  </>,
];

export default function CarregandoSimulador() {
  return (
    <TelaCarregando>
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="rota"
        porValor={{
          rota: (
            <>
              <EsqueletoDeCabecalho {...CABECALHOS.simulador} />
              <EsqueletoDeAbas rotulo="Seções do simulador" abas={ABAS} ativa={0} />
              {ESQUELETOS_DO_SIMULADOR.rota}
            </>
          ),
          conversa: (
            <>
              <EsqueletoDeCabecalho {...CABECALHOS.conversaDeTeste} />
              <EsqueletoDeAbas rotulo="Seções do simulador" abas={ABAS} ativa={1} />
              {ESQUELETOS_DO_SIMULADOR.conversa}
            </>
          ),
        }}
      />
    </TelaCarregando>
  );
}
