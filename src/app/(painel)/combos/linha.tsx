'use client';
// O que se faz numa linha da lista de combos: ligar/desligar (um toque, aviso leve) e o menu (editar, duplicar).
import { useRouter } from 'next/navigation';
import { MenuDeAcoes } from '@/components/menu-de-acoes';
import { Interruptor } from '@/components/pecas';
import { tentar } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDosCombos } from '@/i18n/combos';
import { textosComuns } from '@/i18n/comum';
import { acaoAlternarCombo, acaoDuplicarCombo } from './acoes';

export function AtivoDoCombo({ id, ativo, podeEditar }: { id: string; ativo: boolean; podeEditar: boolean }) {
  const t = useTextos(textosDosCombos);
  const roteador = useRouter();
  const { avisar } = useResultado();
  if (!podeEditar) return <span className="t-sm">{ativo ? t.linha.ativo : t.linha.desligado}</span>;
  return (
    <Interruptor
      nome={`ativo-${id}`}
      ligado={ativo}
      rotuloAcessivel={t.linha.ligou(id)}
      aoMudar={async (ligado) => {
        const r = await tentar(() => acaoAlternarCombo(id, ligado));
        if (!r.ok) return avisar(r.mensagem, 'stop');
        avisar(ligado ? t.linha.ligou(id) : t.linha.desligou(id));
        roteador.refresh();
      }}
    />
  );
}

export function MenuDoCombo({ id, podeEditar }: { id: string; podeEditar: boolean }) {
  const t = useTextos(textosDosCombos);
  const c = useTextos(textosComuns);
  const roteador = useRouter();
  const { mostrar } = useResultado();
  return (
    <MenuDeAcoes
      rotulo={t.linha.acoes(id)}
      itens={[
        { rotulo: podeEditar ? c.editar : t.linha.ver, icone: podeEditar ? 'pencil' : 'eye', href: `/combos/${encodeURIComponent(id)}` },
        ...(podeEditar
          ? [
              {
                rotulo: t.linha.duplicar,
                icone: 'copy' as const,
                aoEscolher: async () => {
                  const r = await tentar(() => acaoDuplicarCombo(id));
                  if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.linha.naoFoiPossivelDuplicar, mensagem: r.mensagem });
                  roteador.push(`/combos/${encodeURIComponent(r.dados.id)}`);
                },
              },
            ]
          : []),
      ]}
    />
  );
}
