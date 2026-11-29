import { integracoes as en } from './en/integracoes';
import type { Tabela } from './idioma';
import { integracoes as pt, type TextosDasIntegracoes } from './pt/integracoes';

export const textosDasIntegracoes: Tabela<TextosDasIntegracoes> = { 'pt-BR': pt, en };
