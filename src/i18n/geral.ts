import { geral as en } from './en/geral';
import type { Tabela } from './idioma';
import { geral as pt, type TextosGerais } from './pt/geral';

export const textosGerais: Tabela<TextosGerais> = { 'pt-BR': pt, en };
