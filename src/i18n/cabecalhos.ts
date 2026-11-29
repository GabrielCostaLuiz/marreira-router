import { cabecalhos as en } from './en/cabecalhos';
import type { Tabela } from './idioma';
import { cabecalhos as pt, type TextosDosCabecalhos } from './pt/cabecalhos';

export const textosDosCabecalhos: Tabela<TextosDosCabecalhos> = { 'pt-BR': pt, en };
