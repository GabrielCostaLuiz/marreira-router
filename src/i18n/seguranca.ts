import { seguranca as en } from './en/seguranca';
import type { Tabela } from './idioma';
import { seguranca as pt, type TextosDaSeguranca } from './pt/seguranca';

export const textosDaSeguranca: Tabela<TextosDaSeguranca> = { 'pt-BR': pt, en };
