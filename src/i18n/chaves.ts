import { chaves as en } from './en/chaves';
import type { Tabela } from './idioma';
import { chaves as pt, type TextosDasChaves } from './pt/chaves';

export const textosDasChaves: Tabela<TextosDasChaves> = { 'pt-BR': pt, en };
