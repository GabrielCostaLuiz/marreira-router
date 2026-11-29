import { comum as en } from './en/comum';
import type { Tabela } from './idioma';
import { comum as pt, type TextosComuns } from './pt/comum';

export const textosComuns: Tabela<TextosComuns> = { 'pt-BR': pt, en };
