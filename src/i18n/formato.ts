import { formato as en } from './en/formato';
import type { Tabela } from './idioma';
import { formato as pt, type TextosDoFormato } from './pt/formato';

export const textosDoFormato: Tabela<TextosDoFormato> = { 'pt-BR': pt, en };
