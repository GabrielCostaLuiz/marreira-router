import { auditoria as en } from './en/auditoria';
import type { Tabela } from './idioma';
import { auditoria as pt, type TextosDaAuditoria } from './pt/auditoria';

export const textosDaAuditoria: Tabela<TextosDaAuditoria> = { 'pt-BR': pt, en };
