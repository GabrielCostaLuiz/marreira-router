import { contas as en } from './en/contas';
import type { Tabela } from './idioma';
import { contas as pt, type TextosDasContas } from './pt/contas';

export const textosDasContas: Tabela<TextosDasContas> = { 'pt-BR': pt, en };
