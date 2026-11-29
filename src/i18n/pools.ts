import { pools as en } from './en/pools';
import type { Tabela } from './idioma';
import { pools as pt, type TextosDosPools } from './pt/pools';

export const textosDosPools: Tabela<TextosDosPools> = { 'pt-BR': pt, en };
