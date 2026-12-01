// Anexos (imagem, PDF, áudio): chegam a um provedor+modelo? Duas coisas decidem, as duas no motor do 9router:
//   1. o FILTRO do motor apaga o que a tabela de capacidades diz que o modelo não lê (`stripUnsupportedModalities`,
//      com `getCapabilitiesForModel(provedor, modelo)`), trocando o arquivo por um aviso, sem erro nenhum;
//   2. a TRADUÇÃO do formato do cliente para o do provedor perde alguns anexos pelo caminho (some, vira texto com o
//      base64 dentro, ou sai embrulhado como outro tipo).
// Com passagem nativa (Claude Code numa conta Claude, Codex CLI numa conta Codex) o motor não faz nem uma coisa nem
// outra: o corpo vai como veio. É a mesma resposta para a rota (quem não recebe o anexo fica fora, com o motivo), para o
// `/v1/models` e para os indicadores do painel.
import { PROVIDER_ID_TO_ALIAS, getModelSupportedFormats, getModelTargetFormat } from 'open-sse/config/providerModels.js';
import { getCapabilitiesForModel } from 'open-sse/providers/capabilities.js';
import { getTargetFormat, resolveTransport } from 'open-sse/services/provider.js';
import { FORMATS } from 'open-sse/translator/formats.js';
import { detectClientTool, isNativePassthrough } from 'open-sse/utils/clientDetector.js';
import type { ChegadaDoAnexo, TipoDeAnexo } from '@/engine/tipos';

/** Os formatos em que um cliente fala com o roteador, com o nome que sai no `/v1/models`. */
export const FORMATOS_DE_API = ['chat_completions', 'responses', 'messages', 'gemini'] as const;
export type FormatoDeApi = (typeof FORMATOS_DE_API)[number];

const FORMATO_NO_MOTOR: Record<FormatoDeApi, string> = {
  chat_completions: FORMATS.OPENAI,
  responses: FORMATS.OPENAI_RESPONSES,
  messages: FORMATS.CLAUDE,
  // O pedido Gemini entra no motor como Antigravity (ver `gemini.ts`).
  gemini: FORMATS.ANTIGRAVITY,
};

const CAPACIDADE_DO_ANEXO: Record<TipoDeAnexo, string> = { imagem: 'vision', pdf: 'pdf', audio: 'audioInput' };

const FAMILIA_GEMINI = [FORMATS.GEMINI, FORMATS.GEMINI_CLI, FORMATS.ANTIGRAVITY, FORMATS.VERTEX];

/** Os formatos de provedor para os quais a tradução leva um PDF, venha o pedido no formato que vier (patch 007). */
const DESTINOS_DO_PDF: readonly string[] = [FORMATS.OPENAI, FORMATS.OPENAI_RESPONSES, FORMATS.CLAUDE, ...FAMILIA_GEMINI];

/** Para onde a tradução leva o áudio, por formato do cliente (o da Anthropic não tem bloco de áudio). */
const DESTINOS_DO_AUDIO: Record<string, readonly string[]> = {
  [FORMATS.OPENAI]: [FORMATS.OPENAI, ...FAMILIA_GEMINI],
  [FORMATS.OPENAI_RESPONSES]: [FORMATS.OPENAI_RESPONSES, FORMATS.OPENAI, ...FAMILIA_GEMINI],
  [FORMATS.ANTIGRAVITY]: FAMILIA_GEMINI,
};

/**
 * A tradução do motor leva o anexo no bloco certo? Medido no tradutor de verdade; `anexos.test.ts` mede de novo e
 * reprova quando um sync do motor mudar a resposta. Imagem passa em tudo menos no Cursor.
 */
export function traducaoLevaOAnexo(formatoDeOrigem: string, destino: string, tipo: TipoDeAnexo): boolean {
  if (tipo === 'imagem') return destino !== FORMATS.CURSOR;
  if (tipo === 'pdf') return DESTINOS_DO_PDF.includes(destino);
  return DESTINOS_DO_AUDIO[formatoDeOrigem]?.includes(destino) ?? false;
}

/** O formato em que o motor vai falar com o provedor: a mesma conta do `chatCore`. */
export function formatoDoDestino(upstreamId: string, modelo: string, formatoDeOrigem: string): string {
  const alias = PROVIDER_ID_TO_ALIAS[upstreamId] || upstreamId;
  const doModelo = getModelTargetFormat(alias, modelo);
  const aceitos = getModelSupportedFormats(alias, modelo);
  const transporte = !aceitos || aceitos.includes(formatoDeOrigem) ? resolveTransport(upstreamId, formatoDeOrigem) : doModelo ? resolveTransport(upstreamId, doModelo) : null;
  return transporte?.format || doModelo || getTargetFormat(upstreamId);
}

/** Passagem nativa: a ferramenta e o provedor são da mesma casa, e o motor manda o corpo como veio. */
export function repasseNativo(cabecalhos: Record<string, string>, corpo: unknown, upstreamId: string): boolean {
  return isNativePassthrough(detectClientTool(cabecalhos, corpo), upstreamId);
}

/**
 * `modelo`: o motor apaga o anexo porque a tabela não diz que o modelo o lê; `conversao`: o modelo lê, mas a tradução
 * deste formato para o do provedor não leva o arquivo.
 */
export function comoChegaOAnexo(upstreamId: string, modelo: string, formatoDeOrigem: string, tipo: TipoDeAnexo): ChegadaDoAnexo {
  if (getCapabilitiesForModel(upstreamId, modelo)[CAPACIDADE_DO_ANEXO[tipo]] !== true) return 'modelo';
  return traducaoLevaOAnexo(formatoDeOrigem, formatoDoDestino(upstreamId, modelo, formatoDeOrigem), tipo) ? 'chega' : 'conversao';
}

/** Em quais formatos de API cada anexo chega a este provedor+modelo (sem passagem nativa). */
export function anexosPorFormato(upstreamId: string, modelo: string): Record<TipoDeAnexo, FormatoDeApi[]> {
  const onde = (tipo: TipoDeAnexo) => FORMATOS_DE_API.filter((f) => comoChegaOAnexo(upstreamId, modelo, FORMATO_NO_MOTOR[f], tipo) === 'chega');
  return { imagem: onde('imagem'), pdf: onde('pdf'), audio: onde('audio') };
}
