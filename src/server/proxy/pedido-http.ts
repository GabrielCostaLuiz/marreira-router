// O que o executor extrai do pedido HTTP antes de chamar o motor de roteamento: IP do cliente, imagem no corpo, nome
// do cliente, listas dos cabeçalhos X-MR-* e o custo do uso. Funções puras (testadas sem servidor).
import type { Idioma } from '@/i18n/idioma';
import { textosDoProxy } from '@/i18n/proxy';
import { ESTRATEGIAS, type Estrategia } from '@/engine/esquemas';
import type { Modelo, TipoDeAnexo } from '@/engine/tipos';

/**
 * IP do cliente, ou null quando não dá para saber de verdade.
 *
 * O route handler do Next não expõe o endereço do socket, e o servidor do Next só preenche `X-Forwarded-For` quando o
 * pedido chega SEM ele: se o cliente manda um, passa intacto (conferido por HTTP em 26/11/2026, `X-Forwarded-For:
 * 10.9.9.9` chegou como veio). Então, exposto direto (`saltos` 0), o cabeçalho é do cliente e não vale nada: devolve
 * null, e a chave com lista de IPs falha fechada. Atrás de `saltos` proxies confiáveis, cada um acrescenta (ou, como o
 * Caddy, reescreve) o endereço de quem falou com ele: o cliente é o item escrito pelo proxy mais externo.
 */
export function ipDoCliente(headers: Headers, saltos: number): string | null {
  if (saltos < 1) return null;
  const lista = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (lista.length) return lista[lista.length - saltos] ?? null;
  // nginx com `proxy_set_header X-Real-IP $remote_addr` (reescreve, não acrescenta).
  return saltos === 1 ? headers.get('x-real-ip')?.trim() || null : null;
}

/** Proxies confiáveis na frente do app (`MR_PROXIES_CONFIAVEIS`, padrão 0 = exposto direto). */
export function saltosDeProxy(): number {
  const n = Number(process.env.MR_PROXIES_CONFIAVEIS ?? 0);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** O tipo de anexo de cada `type` de bloco (OpenAI, Anthropic e Responses): os mesmos que o filtro do motor apaga. */
const ANEXO_DO_BLOCO: Record<string, TipoDeAnexo> = {
  image_url: 'imagem',
  image: 'imagem',
  input_image: 'imagem',
  file: 'pdf',
  input_file: 'pdf',
  document: 'pdf',
  input_audio: 'audio',
  audio_url: 'audio',
  audio: 'audio',
  speech: 'audio',
};

function anexoDoMime(mime: unknown): TipoDeAnexo | null {
  if (typeof mime !== 'string') return null;
  if (mime.startsWith('image/')) return 'imagem';
  if (mime.startsWith('audio/')) return 'audio';
  return mime === 'application/pdf' ? 'pdf' : null;
}

/**
 * Os anexos que o corpo traz, no pedido atual ou no histórico da conversa, inclusive dentro do resultado de ferramenta.
 * Só segue os campos da conversa: o esquema de uma ferramenta com `type: "file"` não é anexo.
 */
export function anexosDoPedido(corpo: unknown, semVideo = false): TipoDeAnexo[] {
  const achados = new Set<TipoDeAnexo>();
  const visitar = (no: unknown, profundidade: number): void => {
    if (profundidade > 6 || no === null || typeof no !== 'object') return;
    if (Array.isArray(no)) {
      for (const item of no) visitar(item, profundidade + 1);
      return;
    }
    const obj = no as Record<string, unknown>;
    if (semVideo && blocoDeVideo(obj)) return;
    if (typeof obj.type === 'string' && Object.hasOwn(ANEXO_DO_BLOCO, obj.type)) achados.add(ANEXO_DO_BLOCO[obj.type]!);
    // Gemini: `{ inlineData: { mimeType: 'image/png', data } }` ou `{ fileData: { mimeType, fileUri } }` dentro de `parts`.
    for (const campo of ['inlineData', 'fileData']) {
      const doMime = anexoDoMime((obj[campo] as { mimeType?: unknown } | undefined)?.mimeType);
      if (doMime) achados.add(doMime);
    }
    for (const campo of ['messages', 'input', 'content', 'contents', 'parts']) if (campo in obj) visitar(obj[campo], profundidade + 1);
  };
  visitar(corpo, 0);
  return [...achados];
}

/** O pedido traz áudio? Formatos OpenAI/Anthropic e dados inline do Gemini. */
export function temAudio(corpo: unknown): boolean {
  const visitar = (no: unknown, profundidade: number): boolean => {
    if (profundidade > 6 || no === null || typeof no !== 'object') return false;
    if (Array.isArray(no)) return no.some((item) => visitar(item, profundidade + 1));
    const obj = no as Record<string, unknown>;
    const tipo = obj.type;
    if (typeof tipo === 'string' && /(?:audio|speech)/i.test(tipo)) return true;
    for (const campo of ['inlineData', 'fileData']) {
      const mime = (obj[campo] as { mimeType?: unknown } | undefined)?.mimeType;
      if (typeof mime === 'string' && mime.startsWith('audio/')) return true;
    }
    return ['messages', 'input', 'content', 'contents', 'parts'].some((campo) => campo in obj && visitar(obj[campo], profundidade + 1));
  };
  return visitar(corpo, 0);
}
/** Um bloco de conteúdo que carrega vídeo, inclusive os que usam o campo de imagem ou de arquivo com `data:video/`. */
function blocoDeVideo(obj: Record<string, unknown>): boolean {
  if (obj.type === 'video_url' || obj.type === 'input_video' || obj.type === 'video') return true;
  const imagem = obj.image_url;
  const arquivo = (obj.file as { file_data?: unknown } | undefined)?.file_data ?? obj.file_data;
  const endereco = typeof imagem === 'string' ? imagem : (imagem as { url?: unknown } | undefined)?.url;
  const fonte = (obj.source as { media_type?: unknown } | undefined)?.media_type;
  if ([endereco, arquivo].some((v) => typeof v === 'string' && v.startsWith('data:video/'))) return true;
  if (typeof fonte === 'string' && fonte.startsWith('video/')) return true;
  return ['inlineData', 'inline_data', 'fileData', 'file_data'].some((campo) => {
    const dado = obj[campo] as { mimeType?: unknown; mime_type?: unknown } | undefined;
    const mime = typeof dado === 'object' ? (dado?.mimeType ?? dado?.mime_type) : undefined;
    return typeof mime === 'string' && mime.startsWith('video/');
  });
}

/** O pedido traz vídeo, na mensagem atual ou no histórico? */
export function temVideo(corpo: unknown): boolean {
  const visitar = (no: unknown, profundidade: number): boolean => {
    if (profundidade > 6 || no === null || typeof no !== 'object') return false;
    if (Array.isArray(no)) return no.some((item) => visitar(item, profundidade + 1));
    const obj = no as Record<string, unknown>;
    return blocoDeVideo(obj) || ['messages', 'input', 'content', 'contents', 'parts'].some((campo) => campo in obj && visitar(obj[campo], profundidade + 1));
  };
  return visitar(corpo, 0);
}

/** O pedido traz imagem (vídeo não conta)? É a condição das regras de rota. */
export const temImagem = (corpo: unknown): boolean => anexosDoPedido(corpo, true).includes('imagem');

const CLIENTES: Array<[RegExp, string]> = [
  [/claude-cli|claude-code/i, 'Claude Code'],
  [/codex/i, 'Codex'],
  [/cursor/i, 'Cursor'],
  [/cline/i, 'Cline'],
  [/roo-?code/i, 'Roo Code'],
  [/kilo/i, 'Kilo Code'],
  [/opencode/i, 'OpenCode'],
  [/geminicli|gemini-cli/i, 'Gemini CLI'],
  [/continue/i, 'Continue'],
  [/aider/i, 'Aider'],
  [/openai\/js|openai-node/i, 'SDK OpenAI (Node)'],
  [/openai\/python|openai-python/i, 'SDK OpenAI (Python)'],
  [/anthropic-sdk|anthropic\/(js|python)/i, 'SDK Anthropic'],
  [/curl\//i, 'curl'],
];

export function nomeDoCliente(userAgent: string): string | null {
  return CLIENTES.find(([padrao]) => padrao.test(userAgent))?.[1] ?? null;
}

/** `a, b ,c` → ['a','b','c'] (cabeçalhos X-MR-Accounts e X-MR-Exclude). */
export function listaDoCabecalho(valor: string | null): string[] {
  return (valor ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function estrategiaDoCabecalho(valor: string | null): Estrategia | null {
  const v = valor?.trim().toLowerCase();
  return v && (ESTRATEGIAS as readonly string[]).includes(v) ? (v as Estrategia) : null;
}

/**
 * Sessão para a afinidade de conta: `X-MR-Session` manda (o cliente diz qual conversa é qual, ex.: `repo-api#feat-42`);
 * sem ele, vale a que o motor do 9router deduz (`x-session-id`, metadados do Claude Code, `conversation_id`).
 */
export function sessaoDoPedido(cabecalho: string | null, deduzida: () => string | null): string | null {
  const explicita = cabecalho?.trim().slice(0, 200);
  return explicita || deduzida();
}

/** `X-MR-Compress: off`. Só o que diz "não" com todas as letras: qualquer outro valor não muda nada. */
export const cabecalhoDesligado = (valor: string | null) => valor !== null && /^(0|off|false|no|nao|não)$/i.test(valor.trim());

export const cabecalhoLigado = (valor: string | null) => valor !== null && /^(1|true|yes|sim|on)$/i.test(valor.trim());

/** O uso que entra no custo. `entrada` já inclui o que foi lido do cache e o que foi gravado nele. */
export type UsoCobrado = { entrada: number; saida: number; cache: number; escritaDeCache: number };

const LEITURA_DE_CACHE = 0.1;
/** A gravação de 5 min da Anthropic. A OpenAI não cobra (e não relata) a gravação. */
const ESCRITA_DE_CACHE = 1.25;

const seisCasas = (usd: number) => Math.round(usd * 1e6) / 1e6;

/** Só a parte da entrada do custo (US$): é por ela que se mede o que o compressor economizou. */
export function custoDaEntrada(uso: UsoCobrado, modelo: Modelo): number {
  const lido = Math.min(uso.cache, uso.entrada);
  const gravado = Math.min(uso.escritaDeCache, uso.entrada - lido);
  return ((uso.entrada - lido - gravado + lido * LEITURA_DE_CACHE + gravado * ESCRITA_DE_CACHE) * modelo.precoEntrada) / 1e6;
}

/**
 * Custo do uso pelo preço do catálogo (US$ por milhão). Leitura de cache sai a 10% do preço de entrada (a regra da
 * Anthropic e da OpenAI) e gravação, a 125%. Sem preço no catálogo, sem custo calculado (null).
 */
export function custoDoUso(uso: UsoCobrado | null, modelo: Modelo | undefined): number | null {
  if (!uso || !modelo) return null;
  return seisCasas(custoDaEntrada(uso, modelo) + (uso.saida * modelo.precoSaida) / 1e6);
}

// ─── Corpo do pedido ─────────────────────────────────────────────────

/**
 * Teto do corpo em JSON de `/v1` e `/v1beta` (conversa, embeddings, imagem, fala). Folgado de propósito: os provedores
 * recusam antes (32 MB na Anthropic, 50 MB de imagem na OpenAI, 20 MB em linha no Gemini). Sem teto nenhum, uma chave
 * válida mandando um corpo de gigabytes ocupava a memória do processo que atende todo mundo.
 */
export const LIMITE_DO_CORPO_JSON = 64 * 1024 * 1024;
/** Teto do multipart da transcrição (o áudio vai no corpo). O mesmo da passagem nativa do ElevenLabs. */
export const LIMITE_DO_CORPO_DE_AUDIO = 100 * 1024 * 1024;

const emMb = (bytes: number) => Math.round(bytes / (1024 * 1024));
/** Por que um corpo acima do teto foi recusado (413). */
export const mensagemDeCorpoGrande = (idioma: Idioma, qual: 'json' | 'audio') => {
  const t = textosDoProxy[idioma].erros;
  return qual === 'json' ? t.corpoGrande(emMb(LIMITE_DO_CORPO_JSON)) : t.audioGrande(emMb(LIMITE_DO_CORPO_DE_AUDIO));
};

/**
 * Lê o corpo cru até o limite, sem guardar mais que isso na memória. `null` = passou do limite: pelo tamanho declarado
 * (recusa antes de ler) ou pelo lido (corpo em pedaços, sem `Content-Length`, ou com o tamanho declarado a menos).
 */
export async function lerCorpoCru(request: Request, limite: number): Promise<ArrayBuffer | null> {
  if (Number(request.headers.get('content-length') ?? 0) > limite) return null;
  if (!request.body) return new ArrayBuffer(0);
  const leitor = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      void leitor.cancel().catch(() => undefined);
      return null;
    }
    partes.push(value);
  }
  const junto = new Uint8Array(total);
  let pos = 0;
  for (const parte of partes) {
    junto.set(parte, pos);
    pos += parte.byteLength;
  }
  return junto.buffer;
}

/** O corpo como objeto JSON. `'grande'` = passou do teto; `null` = não é um objeto JSON. */
export async function lerObjetoJson(request: Request, limite = LIMITE_DO_CORPO_JSON): Promise<Record<string, unknown> | 'grande' | null> {
  const bytes = await lerCorpoCru(request, limite);
  if (!bytes) return 'grande';
  try {
    const lido: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? (lido as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
