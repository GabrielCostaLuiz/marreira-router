import { papeis as en } from './en/papeis';
import type { Tabela } from './idioma';
import { papeis as pt, type TextosDosPapeis } from './pt/papeis';

export const textosDosPapeis: Tabela<TextosDosPapeis> = { 'pt-BR': pt, en };
