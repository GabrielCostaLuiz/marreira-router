import { publico as en } from './en/publico';
import type { Tabela } from './idioma';
import { publico as pt, type TextosPublicos } from './pt/publico';

export const textosPublicos: Tabela<TextosPublicos> = { 'pt-BR': pt, en };
