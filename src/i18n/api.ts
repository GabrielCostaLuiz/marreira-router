import { api as en } from './en/api';
import type { Tabela } from './idioma';
import { api as pt, type TextosDaApi } from './pt/api';

export const textosDaApi: Tabela<TextosDaApi> = { 'pt-BR': pt, en };
