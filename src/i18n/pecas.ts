import { pecas as en } from './en/pecas';
import type { Tabela } from './idioma';
import { pecas as pt, type TextosDasPecas } from './pt/pecas';

export const textosDasPecas: Tabela<TextosDasPecas> = { 'pt-BR': pt, en };
