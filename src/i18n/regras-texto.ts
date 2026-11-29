import { regrasTexto as en } from './en/regras-texto';
import type { Tabela } from './idioma';
import { regrasTexto as pt, type TextosDaRegra } from './pt/regras-texto';

export const textosDaRegra: Tabela<TextosDaRegra> = { 'pt-BR': pt, en };
