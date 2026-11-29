import { destino as en } from './en/destino';
import type { Tabela } from './idioma';
import { destino as pt, type TextosDoDestino } from './pt/destino';

export const textosDoDestino: Tabela<TextosDoDestino> = { 'pt-BR': pt, en };
