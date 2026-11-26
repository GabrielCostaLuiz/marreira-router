// Textos curtos de uma chave, usados na lista e no detalhe.
import type { ModelosDaChave } from '@/engine/esquemas';
import { plural } from '@/lib/formato';

export function rotuloDosModelos(modelos: ModelosDaChave): string {
  const { mode, list, combos, forced } = modelos;
  const mais = combos.length ? ` + ${plural(combos.length, 'combo', 'combos')}` : '';
  if (forced) return `Fixo: ${forced}`;
  if (mode === 'pattern') return `Padrão: ${list.join(', ')}`;
  if (mode === 'list') return `${plural(list.length, 'modelo', 'modelos')}${mais}`;
  return `Todos do alcance${mais}`;
}
