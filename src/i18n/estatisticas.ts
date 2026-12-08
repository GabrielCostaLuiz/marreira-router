import { estatisticas as en } from './en/estatisticas';
import type { Tabela } from './idioma';
import { estatisticas as pt, type TextosDasEstatisticas } from './pt/estatisticas';

export const textosDasEstatisticas: Tabela<TextosDasEstatisticas> = { 'pt-BR': pt, en };
