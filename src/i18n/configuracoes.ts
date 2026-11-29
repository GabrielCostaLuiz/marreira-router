import { configuracoes as en } from './en/configuracoes';
import type { Tabela } from './idioma';
import { configuracoes as pt, type TextosDasConfiguracoes } from './pt/configuracoes';

export const textosDasConfiguracoes: Tabela<TextosDasConfiguracoes> = { 'pt-BR': pt, en };
