// O que o Marreira Router faz direto na API do ElevenLabs, fora do motor do 9router (que só tem fala e transcrição):
// a cota de créditos da conta e a passagem nativa (`/v1/elevenlabs/*`, qualquer chamada da API oficial). Endereço e
// cabeçalho vêm do registro do motor (`ttsConfig`), a fonte única; a chave da conta vai só no `xi-api-key`.
import type { Idioma } from '@/i18n/idioma';
import { textosDoUpstream } from '@/i18n/upstream';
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
export function chaveDoElevenLabs(credenciais: CredenciaisDoMotor, idioma: Idioma): string {
  const chave = typeof credenciais.apiKey === 'string' ? credenciais.apiKey : '';
  if (!chave) throw new Error(textosDoUpstream[idioma].semChave);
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
export async function erroDoElevenLabs(r: Response, idioma: Idioma): Promise<string> {
  return motivoDoElevenLabs(await r.text().catch(() => '')) || textosDoUpstream[idioma].elevenlabs.respondeu(r.status);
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
 * `semLeitura` com o motivo no idioma pedido (chave sem `user_read` diz qual permissão liberar), e nunca "not implemented": a
 * tarefa de cota guarda esse texto como "provedor sem leitor" e deixaria de ler TODAS as contas do ElevenLabs.
 */
export async function lerAssinaturaElevenLabs(credenciais: CredenciaisDoMotor, idioma: Idioma, prazoMs = 20_000): Promise<CotaLida> {
  const { origem, cabecalho } = apiDoElevenLabs();
  const r = await fetch(`${origem}/v1/user/subscription`, { headers: { [cabecalho]: chaveDoElevenLabs(credenciais, idioma) }, signal: AbortSignal.timeout(prazoMs) });
  if (!r.ok) {
    const motivo = await erroDoElevenLabs(r, idioma);
    const legivel = mensagemLegivel(motivo, idioma);
    return { semLeitura: permissaoQueFalta(motivo) ? legivel : `${r.status}: ${legivel}` };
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
  /** Em que idioma contar uma falha que não veio do provedor. */
  idioma: Idioma;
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
  const t = textosDoUpstream[c.idioma].elevenlabs;
  const url = new URL(`${c.caminho}${c.consulta}`, origem);
  if (url.origin !== origem) return { success: false, status: 400, error: t.foraDaApi, resetsAtMs: null };
  const cabecalhos: Record<string, string> = { [cabecalho]: chaveDoElevenLabs(c.credenciais, c.idioma) };
  for (const nome of CABECALHOS_QUE_SEGUEM) if (c.cabecalhos[nome]) cabecalhos[nome] = c.cabecalhos[nome];
  const semCorpo = c.metodo === 'GET' || c.metodo === 'HEAD';
  const r = await fetch(url, { method: c.metodo, headers: cabecalhos, body: semCorpo ? undefined : (c.corpo ?? undefined), redirect: 'manual', signal: c.sinal });
  if (r.status >= 300 && r.status < 400) {
    void r.body?.cancel().catch(() => undefined);
    return { success: false, status: 502, error: t.redirecionou(r.status), resetsAtMs: null };
  }
  if (r.ok || (r.status < 500 && !FALHA_DA_CONTA.has(r.status))) return { success: true, response: r };
  const texto = await r.text().catch(() => '');
  const motivo = motivoDoElevenLabs(texto) || t.respondeu(r.status);
  if ((r.status === 401 || r.status === 403) && permissaoQueFalta(motivo)) return { success: true, response: new Response(texto, { status: r.status, headers: r.headers }) };
  const espera = Number(r.headers.get('retry-after'));
  return { success: false, status: r.status, error: motivo, resetsAtMs: r.status === 429 && espera > 0 ? Date.now() + espera * 1000 : null };
}

// ─── Vozes (painel) ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Uma voz da conta. `propria` = clonada, criada ou profissional DA conta: só essas se apagam. As prontas são do ElevenLabs,
 * e as da biblioteca (`tipo: library`) são de quem as publicou.
 */
export type VozDaConta = { id: string; nome: string; tipo: string; idioma: string | null; descricao: string | null; previa: string | null; propria: boolean };
export type RespostaDoElevenLabs<T> = { ok: true; dados: T } | { ok: false; status: number; mensagem: string };

const TIPOS_PROPRIOS = new Set(['cloned', 'generated', 'professional']);

/** Um pedido do painel à API do ElevenLabs, com a chave da conta. Recusa vira a mensagem legível, no idioma pedido. */
async function pedirAoElevenLabs<T>(credenciais: CredenciaisDoMotor, idioma: Idioma, caminho: string, opcoes: { metodo?: string; json?: unknown; corpo?: FormData } = {}, prazoMs = 30_000): Promise<RespostaDoElevenLabs<T>> {
  const { origem, cabecalho } = apiDoElevenLabs();
  const cabecalhos: Record<string, string> = { [cabecalho]: chaveDoElevenLabs(credenciais, idioma) };
  if (opcoes.json !== undefined) cabecalhos['content-type'] = 'application/json';
  const r = await fetch(`${origem}${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    headers: cabecalhos,
    body: opcoes.json !== undefined ? JSON.stringify(opcoes.json) : opcoes.corpo,
    redirect: 'manual',
    signal: AbortSignal.timeout(prazoMs),
  });
  if (!r.ok) return { ok: false, status: r.status, mensagem: mensagemLegivel(await erroDoElevenLabs(r, idioma), idioma) };
  return { ok: true, dados: (await r.json().catch(() => ({}))) as T };
}

type VozDaApi = { voice_id?: string; name?: string; category?: string; description?: string | null; preview_url?: string | null; labels?: { language?: string } | null; is_owner?: boolean | null };

/**
 * De quem é a voz. Voz copiada da biblioteca do ElevenLabs vem com a categoria do dono original (`professional`,
 * `cloned`…) e `is_owner: false`: vira `library` e não é da conta. Sem `is_owner` (API antiga), vale a categoria.
 */
function donoDaVoz(v: VozDaApi): { tipo: string; propria: boolean } {
  const categoria = v.category || 'premade';
  if (v.is_owner === false && TIPOS_PROPRIOS.has(categoria)) return { tipo: 'library', propria: false };
  return { tipo: categoria, propria: v.is_owner ?? TIPOS_PROPRIOS.has(categoria) };
}

/** As vozes da conta (`GET /v1/voices`): as prontas, as clonadas, as criadas e as que vieram da biblioteca. */
export async function listarVozesElevenLabs(credenciais: CredenciaisDoMotor, idioma: Idioma): Promise<RespostaDoElevenLabs<VozDaConta[]>> {
  const r = await pedirAoElevenLabs<{ voices?: VozDaApi[] }>(credenciais, idioma, '/v1/voices');
  if (!r.ok) return r;
  const vozes = (r.dados.voices ?? []).flatMap((v): VozDaConta[] =>
    v.voice_id
      ? [
          {
            id: v.voice_id,
            nome: v.name || v.voice_id,
            idioma: v.labels?.language ?? null,
            descricao: v.description || null,
            // A prévia é um mp3 público do ElevenLabs; endereço que não for https não vira <audio>.
            previa: typeof v.preview_url === 'string' && v.preview_url.startsWith('https://') ? v.preview_url : null,
            ...donoDaVoz(v),
          },
        ]
      : [],
  );
  return { ok: true, dados: vozes };
}

/** Apaga uma voz da conta (`DELETE /v1/voices/{id}`). Não tem volta. */
export function apagarVozElevenLabs(credenciais: CredenciaisDoMotor, vozId: string, idioma: Idioma): Promise<RespostaDoElevenLabs<unknown>> {
  return pedirAoElevenLabs(credenciais, idioma, `/v1/voices/${encodeURIComponent(vozId)}`, { metodo: 'DELETE' });
}

/** Uma prévia de voz criada por descrição: o áudio (base64) e o id gerado, que salva a voz se for a escolhida. */
export type PreviaDeVoz = { idGerado: string; audioBase64: string; tipo: string; duracaoS: number | null };

type PreviaDaApi = { generated_voice_id?: string; audio_base_64?: string; media_type?: string; duration_secs?: number };

/**
 * Prévias de uma voz descrita em texto (`POST /v1/text-to-voice/design`). Sem texto de exemplo, o ElevenLabs escreve um
 * (`auto_generate_text`). Gasta créditos da conta; nada fica salvo até `salvarVozDesenhadaElevenLabs`.
 */
export async function desenharVozElevenLabs(credenciais: CredenciaisDoMotor, d: { descricao: string; texto: string | null }, idioma: Idioma): Promise<RespostaDoElevenLabs<{ previas: PreviaDeVoz[]; texto: string | null }>> {
  const r = await pedirAoElevenLabs<{ previews?: PreviaDaApi[]; text?: string }>(
    credenciais,
    idioma,
    '/v1/text-to-voice/design',
    { metodo: 'POST', json: { voice_description: d.descricao, ...(d.texto ? { text: d.texto } : { auto_generate_text: true }) } },
    120_000,
  );
  if (!r.ok) return r;
  const previas = (r.dados.previews ?? []).flatMap((p): PreviaDeVoz[] =>
    p.generated_voice_id && p.audio_base_64
      ? [
          {
            idGerado: p.generated_voice_id,
            audioBase64: p.audio_base_64,
            // Vira `data:<tipo>;base64,…` no <audio> do painel: só tipo de áudio, nada mais entra no endereço.
            tipo: p.media_type && /^audio\/[\w.+-]+$/.test(p.media_type) ? p.media_type : 'audio/mpeg',
            duracaoS: typeof p.duration_secs === 'number' ? p.duration_secs : null,
          },
        ]
      : [],
  );
  return { ok: true, dados: { previas, texto: typeof r.dados.text === 'string' ? r.dados.text : null } };
}

/** Salva a prévia escolhida como voz da conta (`POST /v1/text-to-voice`). */
export async function salvarVozDesenhadaElevenLabs(credenciais: CredenciaisDoMotor, d: { idGerado: string; nome: string; descricao: string }, idioma: Idioma): Promise<RespostaDoElevenLabs<{ vozId: string }>> {
  const r = await pedirAoElevenLabs<{ voice_id?: string }>(credenciais, idioma, '/v1/text-to-voice', { metodo: 'POST', json: { voice_name: d.nome, voice_description: d.descricao, generated_voice_id: d.idGerado } });
  if (!r.ok) return r;
  return r.dados.voice_id ? { ok: true, dados: { vozId: r.dados.voice_id } } : { ok: false, status: 502, mensagem: textosDoUpstream[idioma].elevenlabs.semIdDaCriada };
}

/** Clonagem instantânea (`POST /v1/voices/add`): os áudios de amostra viram uma voz da conta. */
export async function clonarVozElevenLabs(
  credenciais: CredenciaisDoMotor,
  d: { nome: string; descricao: string | null; removerRuido: boolean; arquivos: File[] },
  idioma: Idioma,
): Promise<RespostaDoElevenLabs<{ vozId: string; precisaVerificar: boolean }>> {
  const form = new FormData();
  form.append('name', d.nome);
  if (d.descricao) form.append('description', d.descricao);
  form.append('remove_background_noise', d.removerRuido ? 'true' : 'false');
  for (const arquivo of d.arquivos) form.append('files', arquivo, arquivo.name);
  const r = await pedirAoElevenLabs<{ voice_id?: string; requires_verification?: boolean }>(credenciais, idioma, '/v1/voices/add', { metodo: 'POST', corpo: form }, 180_000);
  if (!r.ok) return r;
  return r.dados.voice_id ? { ok: true, dados: { vozId: r.dados.voice_id, precisaVerificar: r.dados.requires_verification === true } } : { ok: false, status: 502, mensagem: textosDoUpstream[idioma].elevenlabs.semIdDaClonada };
}
