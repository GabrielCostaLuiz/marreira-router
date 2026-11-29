import { combos as en } from './en/combos';
import type { Tabela } from './idioma';
import { combos as pt, type TextosDosCombos } from './pt/combos';

export const textosDosCombos: Tabela<TextosDosCombos> = { 'pt-BR': pt, en };
