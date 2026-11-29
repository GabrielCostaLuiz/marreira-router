import { saude as en } from './en/saude';
import type { Tabela } from './idioma';
import { saude as pt, type TextosDaSaude } from './pt/saude';

export const textosDaSaude: Tabela<TextosDaSaude> = { 'pt-BR': pt, en };
