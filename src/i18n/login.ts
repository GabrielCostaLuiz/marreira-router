import { login as en } from './en/login';
import type { Tabela } from './idioma';
import { login as pt, type TextosDoLogin } from './pt/login';

export const textosDoLogin: Tabela<TextosDoLogin> = { 'pt-BR': pt, en };
