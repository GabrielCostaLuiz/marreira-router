// O que o Marreira Router faz direto na API do ElevenLabs, fora do motor do 9router (que só tem fala e transcrição):
// a cota de créditos da conta e a passagem nativa (`/v1/elevenlabs/*`, qualquer chamada da API oficial). Endereço e
// cabeçalho vêm do registro do motor (`ttsConfig`), a fonte única; a chave da conta vai só no `xi-api-key`.
import { mensagemLegivel, permissaoQueFalta } from '@/engine/falhas';
import REGISTRY from 'open-sse/providers/registry/index.js';
import type { CotaLida } from './cotas';
import { normalizarJanelas } from './cotas';
import type { CredenciaisDoMotor } from './index';

export const UPSTREAM_ELEVENLABS = 'elevenlabs';

type ConfigDaApi = { origem: string; cabecalho: string };

/** Origem da API (`https://api.elevenlabs.io`) e o cabeçalho da chave, do registro do motor. */
export function apiDoElevenLabs(): ConfigDaApi {
  const tts = REGISTRY.find((e) => e.id === UPSTREAM_ELEVENLABS)?.ttsConfig as { baseUrl?: string; authHeader?: string } | undefined;
  if (!tts?.baseUrl || !tts.authHeader) throw new Error('o registro do motor não tem o endereço do ElevenLabs');
  return { origem: new URL(tts.baseUrl).origin, cabecalho: tts.authHeader };
}

/** A chave de API da conta, ou erro legível. */
export function chaveDoElevenLabs(credenciais: CredenciaisDoMotor): string {
  const chave = typeof credenciais.apiKey === 'string' ? credenciais.apiKey : '';
  if (!chave) throw new Error('a conta não tem chave de API');
  return chave;
}

/**
 * O motivo num corpo de erro do ElevenLabs: `{ detail: { message } }`, `{ detail: "…" }` ou a lista de validação do
 * 422 (`{ detail: [{ loc, msg }] }`). Vazio quando não é nenhum desses.
 */
export function motivoDoElevenLabs(texto: string): string {
  let corpo: { detail?: unknown } | null = null;
  try {
    corpo = JSON.parse(texto) as { detail?: unknown };
  } catch {
    return '';
  }
  const d = corpo?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x: { msg?: unknown; loc?: unknown }) => [Array.isArray(x?.loc) ? x.loc.join('.') : '', typeof x?.msg === 'string' ? x.msg : ''].filter(Boolean).join(': ')).filter(Boolean).join('; ');
  if (d && typeof d === 'object' && typeof (d as { message?: unknown }).message === 'string') return (d as { message: string }).message;
  return '';
}

/** O texto do erro de uma resposta do ElevenLabs; sem motivo no corpo, o status. */
export async function erroDoElevenLabs(r: Response): Promise<string> {
  return motivoDoElevenLabs(await r.text().catch(() => '')) || `o ElevenLabs respondeu ${r.status}`;
}

type Assinatura = { tier?: unknown; character_count?: unknown; character_limit?: unknown; next_character_count_reset_unix?: unknown };

/** "creator" → "Creator", "growing_business" → "Growing business". */
function nomeDoPlano(tier: unknown): string | null {
  if (typeof tier !== 'string' || !tier.trim()) return null;
  const t = tier.trim().replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * A cota da conta: créditos usados e o limite do período (`GET /v1/user/subscription`). Recusa do provedor vira
 * `semLeitura` com o motivo em pt-BR (chave sem `user_read` diz qual permissão liberar), e nunca "not implemented": a
 * tarefa de cota guarda esse texto como "provedor sem leitor" e deixaria de ler TODAS as contas do ElevenLabs.
 */
export async function lerAssinaturaElevenLabs(credenciais: CredenciaisDoMotor, prazoMs = 20_000): Promise<CotaLida> {
  const { origem, cabecalho } = apiDoElevenLabs();
  const r = await fetch(`${origem}/v1/user/subscription`, { headers: { [cabecalho]: chaveDoElevenLabs(credenciais) }, signal: AbortSignal.timeout(prazoMs) });
  if (!r.ok) {
    const motivo = await erroDoElevenLabs(r);
    return { semLeitura: permissaoQueFalta(motivo) ? mensagemLegivel(motivo) : `${r.status}: ${mensagemLegivel(motivo)}` };
  }
  const a = (await r.json()) as Assinatura;
  return {
    janelas: normalizarJanelas({ Créditos: { used: a.character_count, total: a.character_limit, resetAt: a.next_character_count_reset_unix } }),
    plano: nomeDoPlano(a.tier),
  };
}

// ─── Passagem nativa ─────────────────────────────────────────────────────────────────────────────────────────────

/** Cabeçalhos do cliente que seguem (lista permitida): a chave do roteador, cookies e o IP do cliente ficam. */
const CABECALHOS_QUE_SEGUEM = ['content-type', 'accept', 'accept-language'];
/** Falha da CONTA (troca de conta, espera, circuito). O resto dos 4xx é erro do pedido e volta ao cliente como veio. */
const FALHA_DA_CONTA = new Set([401, 403, 408, 429]);

export type ChamadaNativa = {
  metodo: string;
  /** `/v1/text-to-speech/<voz>`, já montado e conferido por quem chama. */
  caminho: string;
  /** `?output_format=…` ou vazio. */
  consulta: string;
  corpo: ArrayBuffer | null;
  /** Os cabeçalhos do cliente; só os da lista permitida seguem. */
  cabecalhos: Record<string, string>;
  credenciais: CredenciaisDoMotor;
  sinal: AbortSignal;
};

/** A mesma forma de resultado do motor (`handleChatCore`, `chamarMidia`): o executor trata tudo igual. */
export type ResultadoNativo = { success: true; response: Response } | { success: false; status: number; error: string; resetsAtMs: number | null };

/**
 * Uma chamada à API do ElevenLabs com a chave da conta. Volta `success` (e a resposta intacta, para o stream) quando o
 * provedor atendeu ou quando o erro é do PEDIDO (400, 404, 422…: o SDK precisa do `detail` como veio). 401 por
 * permissão que falta na chave também volta como veio: a chave vale, e o cliente vê qual permissão liberar. Falha da
 * conta (chave recusada, 429, 5xx, rede) volta `success: false` para o executor trocar de conta ou esperar.
 */
export async function chamarElevenLabs(c: ChamadaNativa): Promise<ResultadoNativo> {
  const { origem, cabecalho } = apiDoElevenLabs();
  const url = new URL(`${c.caminho}${c.consulta}`, origem);
  if (url.origin !== origem) return { success: false, status: 400, error: 'o caminho sai da API do ElevenLabs', resetsAtMs: null };
  const cabecalhos: Record<string, string> = { [cabecalho]: chaveDoElevenLabs(c.credenciais) };
  for (const nome of CABECALHOS_QUE_SEGUEM) if (c.cabecalhos[nome]) cabecalhos[nome] = c.cabecalhos[nome];
  const semCorpo = c.metodo === 'GET' || c.metodo === 'HEAD';
  const r = await fetch(url, { method: c.metodo, headers: cabecalhos, body: semCorpo ? undefined : (c.corpo ?? undefined), redirect: 'manual', signal: c.sinal });
  if (r.status >= 300 && r.status < 400) {
    void r.body?.cancel().catch(() => undefined);
    return { success: false, status: 502, error: `o ElevenLabs redirecionou (${r.status}) e a passagem não segue redirecionamento`, resetsAtMs: null };
  }
  if (r.ok || (r.status < 500 && !FALHA_DA_CONTA.has(r.status))) return { success: true, response: r };
  const texto = await r.text().catch(() => '');
  const motivo = motivoDoElevenLabs(texto) || `o ElevenLabs respondeu ${r.status}`;
  if ((r.status === 401 || r.status === 403) && permissaoQueFalta(motivo)) return { success: true, response: new Response(texto, { status: r.status, headers: r.headers }) };
  const espera = Number(r.headers.get('retry-after'));
  return { success: false, status: r.status, error: motivo, resetsAtMs: r.status === 429 && espera > 0 ? Date.now() + espera * 1000 : null };
}
