import { perfis as en } from './en/perfis';
import type { Tabela } from './idioma';
import { perfis as pt, type TextosDosPerfis } from './pt/perfis';

export const textosDosPerfis: Tabela<TextosDosPerfis> = { 'pt-BR': pt, en };
