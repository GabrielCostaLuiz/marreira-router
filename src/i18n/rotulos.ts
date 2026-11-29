import { rotulos as en } from './en/rotulos';
import type { Tabela } from './idioma';
import { rotulos as pt, type TextosDosRotulos } from './pt/rotulos';

export const textosDosRotulos: Tabela<TextosDosRotulos> = { 'pt-BR': pt, en };
