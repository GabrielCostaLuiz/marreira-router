import { modais as en } from './en/modais';
import type { Tabela } from './idioma';
import { modais as pt, type TextosDosModais } from './pt/modais';

export const textosDosModais: Tabela<TextosDosModais> = { 'pt-BR': pt, en };
