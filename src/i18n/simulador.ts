import { simulador as en } from './en/simulador';
import type { Tabela } from './idioma';
import { simulador as pt, type TextosDoSimulador } from './pt/simulador';

export const textosDoSimulador: Tabela<TextosDoSimulador> = { 'pt-BR': pt, en };
