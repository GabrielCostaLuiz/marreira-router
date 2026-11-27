// Saída estruturada (JSON schema): se o cliente pediu um schema, como ele chega ao provedor que vai atender. O motor do
// 9router (com o patch 004) leva o schema no modo nativo de cada família: `output_config.format` no Claude,
// `text.format` no Codex e `response_format` na OpenAI. O resto não tem para onde levar, e o executor diz isso ao
// cliente (`X-MR-Schema`) e no rastro, em vez de deixar o schema sumir calado.
import { PROVIDERS } from 'open-sse/config/providers.js';
import { FORMATS } from 'open-sse/translator/formats.js';
import { getTargetFormat, resolveTransport } from 'open-sse/services/provider.js';

/**
 * - `nativo`: vai no campo de saída estruturada do provedor (ele garante o schema ou recusa com erro);
 * - `instrucao`: vai só como instrução no prompt (compatível com OpenAI cadastrado à mão: o motor rebaixa para
 *   `json_object`, porque muito servidor compatível não tem o modo);
 * - `ausente`: o formato do provedor não tem onde levar o schema; o modelo responde sem ele.
 */
export type ChegadaDoSchema = 'nativo' | 'instrucao' | 'ausente';

type Objeto = Record<string, unknown>;
const objeto = (v: unknown): Objeto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objeto) : null);

/** O pedido traz um JSON schema de saída (não vale `json_object`, que não tem schema). */
export function pedeJsonSchema(corpo: unknown, formatoDeOrigem: string): boolean {
  const c = objeto(corpo);
  if (!c) return false;
  if (formatoDeOrigem === FORMATS.CLAUDE) return objeto(objeto(c.output_config)?.format)?.type === 'json_schema';
  if (formatoDeOrigem === FORMATS.OPENAI_RESPONSES) return objeto(objeto(c.text)?.format)?.type === 'json_schema';
  if (formatoDeOrigem === FORMATS.ANTIGRAVITY || formatoDeOrigem === FORMATS.GEMINI) {
    const config = objeto(c.generationConfig) ?? objeto(objeto(c.request)?.generationConfig);
    return !!config && (config.responseSchema !== undefined || config.responseJsonSchema !== undefined);
  }
  return objeto(c.response_format)?.type === 'json_schema';
}

/** Como o schema chega a `upstreamId` (id do provedor no motor) quando o cliente fala `formatoDeOrigem`. */
export function comoChegaOSchema(upstreamId: string, formatoDeOrigem: string): ChegadaDoSchema {
  // Pedido no formato Gemini passa pelo pivô OpenAI do motor, que não leva `responseSchema` adiante: nenhum garante.
  if (formatoDeOrigem === FORMATS.ANTIGRAVITY || formatoDeOrigem === FORMATS.GEMINI) return 'ausente';
  const alvo = resolveTransport(upstreamId, formatoDeOrigem)?.format ?? getTargetFormat(upstreamId);
  if (alvo === FORMATS.CLAUDE) return PROVIDERS[upstreamId]?.quirks?.dropOutputConfig ? 'ausente' : 'nativo';
  if (alvo === FORMATS.OPENAI_RESPONSES) return 'nativo';
  if (alvo === FORMATS.OPENAI) return upstreamId.startsWith('openai-compatible-') ? 'instrucao' : 'nativo';
  return 'ausente';
}
