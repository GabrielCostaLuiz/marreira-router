'use client';
// O que se faz numa linha da lista de combos: ligar/desligar (um toque, aviso leve) e o menu (editar, duplicar).
import { useRouter } from 'next/navigation';
import { MenuDeAcoes } from '@/components/menu-de-acoes';
import { Interruptor } from '@/components/pecas';
import { tentar } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { acaoAlternarCombo, acaoDuplicarCombo } from './acoes';

export function AtivoDoCombo({ id, ativo, podeEditar }: { id: string; ativo: boolean; podeEditar: boolean }) {
  const roteador = useRouter();
  const { avisar } = useResultado();
  if (!podeEditar) return <span className="t-sm">{ativo ? 'Ativo' : 'Desligado'}</span>;
  return (
    <Interruptor
      nome={`ativo-${id}`}
      ligado={ativo}
      rotuloAcessivel={`Combo ${id} ativo`}
      aoMudar={async (ligado) => {
        const r = await tentar(() => acaoAlternarCombo(id, ligado));
        if (!r.ok) return avisar(r.mensagem, 'stop');
        avisar(ligado ? `Combo ${id} ativo` : `Combo ${id} desligado: chamadas a ele recebem 503`);
        roteador.refresh();
      }}
    />
  );
}

export function MenuDoCombo({ id, podeEditar }: { id: string; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return (
    <MenuDeAcoes
      rotulo={`Ações do combo ${id}`}
      itens={[
        { rotulo: podeEditar ? 'Editar' : 'Ver estágios', icone: podeEditar ? 'pencil' : 'eye', href: `/combos/${encodeURIComponent(id)}` },
        ...(podeEditar
          ? [
              {
                rotulo: 'Duplicar',
                icone: 'copy' as const,
                aoEscolher: async () => {
                  const r = await tentar(() => acaoDuplicarCombo(id));
                  if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível duplicar', mensagem: r.mensagem });
                  roteador.push(`/combos/${encodeURIComponent(r.dados.id)}`);
                },
              },
            ]
          : []),
      ]}
    />
  );
}
