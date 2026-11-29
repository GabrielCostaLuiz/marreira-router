import { recusas as en } from './en/recusas';
import type { Tabela } from './idioma';
import { recusas as pt, type TextosDasRecusas } from './pt/recusas';

export const textosDasRecusas: Tabela<TextosDasRecusas> = { 'pt-BR': pt, en };
