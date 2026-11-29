import { compressao as en } from './en/compressao';
import type { Tabela } from './idioma';
import { compressao as pt, type TextosDaCompressao } from './pt/compressao';

export const textosDaCompressao: Tabela<TextosDaCompressao> = { 'pt-BR': pt, en };
