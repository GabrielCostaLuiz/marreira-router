import { seletor as en } from './en/seletor';
import type { Tabela } from './idioma';
import { seletor as pt, type TextosDoSeletor } from './pt/seletor';

export const textosDoSeletor: Tabela<TextosDoSeletor> = { 'pt-BR': pt, en };
