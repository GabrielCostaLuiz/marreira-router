import { validacao as en } from './en/validacao';
import type { Tabela } from './idioma';
import { validacao as pt, type TextosDaValidacao } from './pt/validacao';

export const textosDaValidacao: Tabela<TextosDaValidacao> = { 'pt-BR': pt, en };
