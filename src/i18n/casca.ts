import { casca as en } from './en/casca';
import type { Tabela } from './idioma';
import { casca as pt, type TextosDaCasca } from './pt/casca';

export const textosDaCasca: Tabela<TextosDaCasca> = { 'pt-BR': pt, en };
