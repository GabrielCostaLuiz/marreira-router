import { requisicoes as en } from './en/requisicoes';
import type { Tabela } from './idioma';
import { requisicoes as pt, type TextosDasRequisicoes } from './pt/requisicoes';

export const textosDasRequisicoes: Tabela<TextosDasRequisicoes> = { 'pt-BR': pt, en };
