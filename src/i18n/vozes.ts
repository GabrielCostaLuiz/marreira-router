import { vozes as en } from './en/vozes';
import type { Tabela } from './idioma';
import { vozes as pt, type TextosDasVozes } from './pt/vozes';

export const textosDasVozes: Tabela<TextosDasVozes> = { 'pt-BR': pt, en };
