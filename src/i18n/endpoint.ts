import { endpoint as en } from './en/endpoint';
import type { Tabela } from './idioma';
import { endpoint as pt, type TextosDoEndpoint } from './pt/endpoint';

export const textosDoEndpoint: Tabela<TextosDoEndpoint> = { 'pt-BR': pt, en };
