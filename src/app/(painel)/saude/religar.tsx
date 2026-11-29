'use client';
// "Fechar circuito" / "Tirar da espera" na tabela da Saúde: a mesma ação de religar da tela do provedor (um toque, aviso
// leve). Não sonda o provedor: a próxima requisição que usar a conta é a sondagem.
import { useRouter } from 'next/navigation';
import { Icone } from '@/components/icone';
import { useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDasContas } from '@/i18n/contas';
import { textosDaSaude } from '@/i18n/saude';
import { acaoReligarConta } from '../provedores/acoes';

export function BotaoReligar({ contaId, conta, rotulo }: { contaId: string; conta: string; rotulo: string }) {
  const t = useTextos(textosDaSaude);
  const { acoes } = useTextos(textosDasContas);
  const roteador = useRouter();
  const { avisar } = useResultado();
  const [enviando, chamar] = useEnvio();
  return (
    <button
      type="button"
      className="btn btn--sm"
      disabled={enviando}
      onClick={async () => {
        const r = await chamar(async () => await acaoReligarConta(contaId));
        if (!r.ok) return avisar(r.mensagem ?? t.religar.falhou, 'stop');
        avisar(acoes.deVoltaARota(conta));
        roteador.refresh();
      }}
    >
      <Icone nome="refresh" />
      {rotulo}
    </button>
  );
}
