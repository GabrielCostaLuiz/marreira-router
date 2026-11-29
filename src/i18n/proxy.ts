import { proxy as en } from './en/proxy';
import type { Tabela } from './idioma';
import { proxy as pt, type TextosDoProxy } from './pt/proxy';

export const textosDoProxy: Tabela<TextosDoProxy> = { 'pt-BR': pt, en };
