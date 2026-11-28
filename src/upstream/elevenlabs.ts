// O que o Marreira Router faz direto na API do ElevenLabs, fora do motor do 9router (que só tem fala e transcrição):
// a cota de créditos da conta. Endereço e cabeçalho vêm do registro do motor (`ttsConfig`), a fonte única; a chave da
// conta vai só no `xi-api-key`.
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

/** O texto do erro do ElevenLabs (`{ detail: { message } }` ou `{ detail: "…" }`); sem corpo, o status. */
export async function erroDoElevenLabs(r: Response): Promise<string> {
  const corpo = (await r.json().catch(() => null)) as { detail?: { message?: string } | string } | null;
  const detalhe = typeof corpo?.detail === 'string' ? corpo.detail : corpo?.detail?.message;
  return detalhe || `o ElevenLabs respondeu ${r.status}`;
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
