import { provedores as en } from './en/provedores';
import type { Tabela } from './idioma';
import { provedores as pt, type TextosDosProvedores } from './pt/provedores';

export const textosDosProvedores: Tabela<TextosDosProvedores> = { 'pt-BR': pt, en };
