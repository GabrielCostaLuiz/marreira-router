import { skill as en } from './en/skill';
import type { Tabela } from './idioma';
import { skill as pt, type TextosDaSkill } from './pt/skill';

export const textosDaSkill: Tabela<TextosDaSkill> = { 'pt-BR': pt, en };
