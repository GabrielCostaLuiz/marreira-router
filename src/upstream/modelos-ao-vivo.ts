// Lista de modelos AO VIVO de um provedor (a rota de modelos dele), para o buscador do painel. O motor não tem isso
// pronto: declara, por provedor, um `modelsUrl` ou o endereço que confere a chave (`validateUrl`, quase sempre a rota
// de modelos). Sem eles, o endereço sai do de conversa (OpenAI `/chat/completions`, Responses, Anthropic `/messages`,
// Gemini `:generateContent`, Ollama `/api/chat`). Endereço e autenticação vêm do executor do próprio motor
// (`buildUrl`, `buildHeaders`), o mesmo da conversa: nenhum cabeçalho de autenticação é montado à mão aqui.
// Provedor SÓ de mídia (ElevenLabs) não tem executor de conversa: a rota de modelos fica na raiz da API do `ttsConfig`
// do registro, com a chave no cabeçalho que ele declara (`authHeader`, "xi-api-key"), como o motor faz na fala.
import type { Idioma } from '@/i18n/idioma';
import type { TextosDoUpstream } from '@/i18n/pt/upstream';
import { textosDoUpstream } from '@/i18n/upstream';
import './shims/dataDir';
import { getExecutor } from 'open-sse/executors/index.js';
import type { CredenciaisDoMotor } from 'open-sse/handlers/chatCore.js';
import REGISTRY from 'open-sse/providers/registry/index.js';
import { motivoDoDestino, problemaNoDestino } from './destino';

export type ModeloAoVivo = { id: string; nome: string | null; contexto: number | null };
export type ListaAoVivo = { ok: true; url: string; modelos: ModeloAoVivo[] } | { ok: false; url: string; status: number; mensagem: string };

const ROTA_DE_LISTA = /\/(models|api\/tags)\/?$/;

/** Onde perguntar a lista: o que o registro declara; senão, derivado do endereço de conversa. `null` = não há onde. */
export function urlDaListaDeModelos(transporte: { modelsUrl?: string; validateUrl?: string } | undefined, urlDeConversa: string | null): string | null {
  if (transporte?.modelsUrl) return transporte.modelsUrl;
  if (transporte?.validateUrl) {
    try {
      if (ROTA_DE_LISTA.test(new URL(transporte.validateUrl).pathname)) return transporte.validateUrl;
    } catch {
      // endereço de validação inválido no registro: cai na derivação
    }
  }
  if (!urlDeConversa) return null;
  const u = urlDeConversa.split('?')[0]!;
  const regras: [RegExp, string][] = [
    [/\/chat\/completions$/, '/models'],
    [/\/responses$/, '/models'],
    [/\/messages$/, '/models'],
    [/\/models\/[^/]+:(stream)?[gG]enerateContent$/, '/models'],
    [/\/api\/chat$/, '/api/tags'],
  ];
  for (const [de, para] of regras) if (de.test(u)) return u.replace(de, para);
  return null;
}

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** Onde um provedor só de mídia lista os modelos: `/v1/models` na raiz da API do `ttsConfig` (ou `sttConfig`). */
export function listaDeMidia(config: { baseUrl?: string; authHeader?: string } | undefined): { url: string; cabecalho: string } | null {
  if (!config?.baseUrl || !config.authHeader) return null;
  try {
    const u = new URL(config.baseUrl);
    const versao = /^\/v\d+\//.exec(u.pathname)?.[0] ?? '/v1/';
    return { url: `${u.origin}${versao}models`, cabecalho: config.authHeader };
  } catch {
    return null;
  }
}

/**
 * Lê os formatos de lista mais comuns: OpenAI e Anthropic (`data[]`), Gemini (`models[]`, `name: models/x`), Ollama,
 * ElevenLabs (lista solta com `model_id`) e lista de ids. Do ElevenLabs sai o que não faz fala
 * (`can_do_text_to_speech: false`, só conversão de voz): o roteador não serve esse serviço.
 */
export function lerListaDeModelos(corpo: unknown): ModeloAoVivo[] {
  const o = (corpo ?? {}) as Record<string, unknown>;
  const itens: unknown[] = Array.isArray(corpo) ? corpo : Array.isArray(o.data) ? o.data : Array.isArray(o.models) ? o.models : [];
  const porId = new Map<string, ModeloAoVivo>();
  for (const x of itens) {
    const r = (typeof x === 'string' ? { id: x } : x) as Record<string, unknown> | null;
    if (!r || typeof r !== 'object') continue;
    if (r.can_do_text_to_speech === false) continue;
    const bruto = texto(r.id) ?? texto(r.model_id) ?? texto(r.model) ?? texto(r.name);
    if (!bruto) continue;
    const id = bruto.replace(/^models\//, '');
    const nomeSolto = texto(r.name);
    const nome = texto(r.display_name) ?? texto(r.displayName) ?? (nomeSolto && nomeSolto !== bruto ? nomeSolto : null);
    const topo = (r.top_provider ?? {}) as Record<string, unknown>;
    const contexto =
      numero(r.context_length) ?? numero(r.context_window) ?? numero(r.inputTokenLimit) ?? numero(r.max_context_length) ?? numero(topo.context_length);
    if (!porId.has(id)) porId.set(id, { id, nome: nome && nome !== id ? nome : null, contexto });
  }
  return [...porId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Pergunta a lista ao provedor com a credencial da conta. `null` = o provedor não publica lista (fica o catálogo do motor). */
export async function listarModelosAoVivo(upstreamId: string, credenciais: CredenciaisDoMotor, idioma: Idioma, prazoMs = 10_000): Promise<ListaAoVivo | null> {
  const t = textosDoUpstream[idioma];
  const entrada = REGISTRY.find((e) => e.id === upstreamId);
  if (entrada?.serviceKinds && !entrada.serviceKinds.includes('llm')) {
    const midia = listaDeMidia((entrada.ttsConfig ?? entrada.sttConfig) as { baseUrl?: string; authHeader?: string } | undefined);
    const chave = typeof credenciais.apiKey === 'string' ? credenciais.apiKey : '';
    if (!midia) return null;
    if (!chave) return { ok: false, url: midia.url, status: 401, mensagem: t.semChave };
    return buscarLista(midia.url, { [midia.cabecalho]: chave, accept: 'application/json' }, t, prazoMs);
  }
  const executor = getExecutor(upstreamId);
  const primeiro = entrada?.models?.[0];
  const referencia = (typeof primeiro === 'string' ? primeiro : primeiro?.id) ?? 'modelo';
  let urlDeConversa: string | null = null;
  try {
    urlDeConversa = await executor.buildUrl(referencia, false, 0, credenciais);
  } catch {
    // executor que pede um dado que a conta não tem (região, id da conta): fica só o que o registro declara
  }
  let url = urlDaListaDeModelos(entrada?.transport, urlDeConversa);
  if (!url) return null;
  if (url.includes('generativelanguage.googleapis.com') && !url.includes('pageSize=')) url += `${url.includes('?') ? '&' : '?'}pageSize=1000`;
  let cabecalhos: Record<string, string>;
  try {
    cabecalhos = { ...(await executor.buildHeaders(credenciais, false, url, referencia)) };
  } catch (e) {
    return { ok: false, url, status: 0, mensagem: t.lista.semAutenticacao((e as Error).message) };
  }
  for (const k of Object.keys(cabecalhos)) if (k.toLowerCase() === 'content-type') delete cabecalhos[k];
  cabecalhos.accept = 'application/json';
  // Endereço posto por quem configura (compatível, servidor local): nunca para dentro do servidor.
  if (typeof credenciais.providerSpecificData?.baseUrl === 'string') {
    const problema = await problemaNoDestino(url);
    if (problema) return { ok: false, url, status: 0, mensagem: motivoDoDestino(problema, idioma) };
  }
  return buscarLista(url, cabecalhos, t, prazoMs);
}

async function buscarLista(url: string, cabecalhos: Record<string, string>, t: TextosDoUpstream, prazoMs: number): Promise<ListaAoVivo> {
  try {
    // Sem seguir redirecionamento: um endereço conferido não pode mandar o servidor para outro, não conferido.
    const r = await fetch(url, { headers: cabecalhos, signal: AbortSignal.timeout(prazoMs), redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) return { ok: false, url, status: r.status, mensagem: t.lista.redirecionou };
    const corpo = await r.text();
    if (!r.ok) return { ok: false, url, status: r.status, mensagem: mensagemDoCorpo(corpo) ?? (r.statusText || `HTTP ${r.status}`) };
    try {
      return { ok: true, url, modelos: lerListaDeModelos(JSON.parse(corpo)) };
    } catch {
      return { ok: false, url, status: r.status, mensagem: t.lista.naoEJson };
    }
  } catch (e) {
    const erro = e as Error;
    return { ok: false, url, status: 0, mensagem: erro.name === 'TimeoutError' ? t.semRespostaEm(Math.round(prazoMs / 1000)) : erro.message };
  }
}

function mensagemDoCorpo(corpo: string): string | null {
  try {
    const j = JSON.parse(corpo) as { error?: { message?: unknown } | string; message?: unknown; detail?: { message?: unknown } | string };
    // ElevenLabs: { detail: { status, message } }.
    const detalhe = typeof j.detail === 'string' ? j.detail : j.detail?.message;
    const m = typeof j.error === 'string' ? j.error : (j.error?.message ?? j.message ?? detalhe);
    return typeof m === 'string' ? m.slice(0, 300) : null;
  } catch {
    return corpo.trim().slice(0, 200) || null;
  }
}
