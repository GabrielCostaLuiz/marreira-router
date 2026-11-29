import { regras as en } from './en/regras';
import type { Tabela } from './idioma';
import { regras as pt, type TextosDasRegras } from './pt/regras';

export const textosDasRegras: Tabela<TextosDasRegras> = { 'pt-BR': pt, en };
