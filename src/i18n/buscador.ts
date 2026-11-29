import { buscador as en } from './en/buscador';
import type { Tabela } from './idioma';
import { buscador as pt, type TextosDoBuscador } from './pt/buscador';

export const textosDoBuscador: Tabela<TextosDoBuscador> = { 'pt-BR': pt, en };
