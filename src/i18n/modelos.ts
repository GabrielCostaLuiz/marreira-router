import { modelos as en } from './en/modelos';
import type { Tabela } from './idioma';
import { modelos as pt, type TextosDosModelos } from './pt/modelos';

export const textosDosModelos: Tabela<TextosDosModelos> = { 'pt-BR': pt, en };
