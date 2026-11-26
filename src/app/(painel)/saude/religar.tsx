'use client';
// "Fechar circuito" / "Tirar da espera" na tabela da Saúde: a mesma ação de religar da tela do provedor (um toque, aviso
// leve). Não sonda o provedor: a próxima requisição que usar a conta é a sondagem.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { acaoReligarConta } from '../provedores/acoes';

export function BotaoReligar({ contaId, conta, rotulo }: { contaId: string; conta: string; rotulo: string }) {
  const roteador = useRouter();
  const { avisar } = useResultado();
  const [enviando, setEnviando] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--sm"
      disabled={enviando}
      onClick={async () => {
        setEnviando(true);
        const r = await acaoReligarConta(contaId);
        setEnviando(false);
        if (!r.ok) return avisar(r.mensagem ?? 'Não foi possível religar a conta.', 'stop');
        avisar(`${conta} de volta à rota`);
        roteador.refresh();
      }}
    >
      <Icone nome="refresh" />
      {rotulo}
    </button>
  );
}
