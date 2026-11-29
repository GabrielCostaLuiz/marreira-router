import { inicio as en } from './en/inicio';
import type { Tabela } from './idioma';
import { inicio as pt, type TextosDoInicio } from './pt/inicio';

export const textosDoInicio: Tabela<TextosDoInicio> = { 'pt-BR': pt, en };
