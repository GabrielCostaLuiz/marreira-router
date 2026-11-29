import { detalhes as en } from './en/detalhes';
import type { Tabela } from './idioma';
import { detalhes as pt, type TextosDosDetalhes } from './pt/detalhes';

export const textosDosDetalhes: Tabela<TextosDosDetalhes> = { 'pt-BR': pt, en };
