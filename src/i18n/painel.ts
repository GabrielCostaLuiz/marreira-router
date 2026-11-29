import { painel as en } from './en/painel';
import type { Tabela } from './idioma';
import { painel as pt, type TextosDoPainel } from './pt/painel';

export const textosDoPainel: Tabela<TextosDoPainel> = { 'pt-BR': pt, en };
