// Esqueleto do Simulador: abas e o corpo da aba pedida na URL (Rota, se nenhuma).
import { EsqueletoDeAbas, EsqueletoDeCabecalho, TelaCarregando } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { EsqueletoPelaBusca } from '@/components/troca-na-url';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDoSimulador } from '@/i18n/simulador';
import { textosDe } from '@/i18n/servidor';
import { esqueletosDoSimulador } from './esqueletos';

export default async function CarregandoSimulador() {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDoSimulador)]);
  const esqueletos = esqueletosDoSimulador(t);
  const abas = [
    <>
      <Icone nome="route" />
      {t.abas.rota}
    </>,
    <>
      <Icone nome="message" />
      {t.abas.conversa}
    </>,
  ];
  return (
    <TelaCarregando>
      <EsqueletoPelaBusca
        parametro="aba"
        padrao="rota"
        porValor={{
          rota: (
            <>
              <EsqueletoDeCabecalho {...cabecalhos.simulador} />
              <EsqueletoDeAbas rotulo={t.abas.rotulo} abas={abas} ativa={0} />
              {esqueletos.rota}
            </>
          ),
          conversa: (
            <>
              <EsqueletoDeCabecalho {...cabecalhos.conversaDeTeste} />
              <EsqueletoDeAbas rotulo={t.abas.rotulo} abas={abas} ativa={1} />
              {esqueletos.conversa}
            </>
          ),
        }}
      />
    </TelaCarregando>
  );
}
