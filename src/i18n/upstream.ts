import { upstream as en } from './en/upstream';
import type { Tabela } from './idioma';
import { upstream as pt, type TextosDoUpstream } from './pt/upstream';

export const textosDoUpstream: Tabela<TextosDoUpstream> = { 'pt-BR': pt, en };
