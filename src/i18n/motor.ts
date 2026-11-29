import { motor as en } from './en/motor';
import type { Tabela } from './idioma';
import { motor as pt, type TextosDoMotor } from './pt/motor';

export const textosDoMotor: Tabela<TextosDoMotor> = { 'pt-BR': pt, en };
