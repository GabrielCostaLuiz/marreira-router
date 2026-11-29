// Textos curtos de uma chave, usados na lista e no detalhe.
import type { ModelosDaChave } from '@/engine/esquemas';
import type { TextosComuns } from '@/i18n/pt/comum';
import type { TextosDasChaves } from '@/i18n/pt/chaves';
import type { Formato } from '@/lib/formato';

/** Quais modelos a chave aceita, em uma linha. Os textos e o `plural` vêm do idioma de quem olha. */
export function rotuloDosModelos(modelos: ModelosDaChave, t: TextosDasChaves, c: TextosComuns, plural: Formato['plural']): string {
  const { mode, list, combos, forced } = modelos;
  const mais = combos.length ? ` + ${plural(combos.length, ...c.plural.combo)}` : '';
  if (forced) return t.modelos.fixo(forced);
  if (mode === 'pattern') return t.modelos.padrao(list.join(', '));
  if (mode === 'list') return `${plural(list.length, ...c.plural.modelo)}${mais}`;
  return `${t.modelos.todosDoAlcance}${mais}`;
}
