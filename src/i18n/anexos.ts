import { anexos as en } from './en/anexos';
import type { Tabela } from './idioma';
import { anexos as pt, type TextosDosAnexos } from './pt/anexos';

export const textosDosAnexos: Tabela<TextosDosAnexos> = { 'pt-BR': pt, en };
