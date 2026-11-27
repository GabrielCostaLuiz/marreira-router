// Catálogo de provedores para o painel, lido do registro do 9router (`open-sse/providers/registry`). É a única
// fonte: provedor novo numa versão nova do motor aparece aqui sozinho depois do sync.
//
// O que o painel ainda NÃO conecta fica no catálogo com o motivo em `pendente` (aparece desligado na tela, em vez de
// sumir): login OAuth (exige o fluxo de cada provedor, com chamada real), sessão web por cookie e os provedores que
// pedem um formulário próprio (Azure, Bedrock, Vertex).
// A pasta de dados vem antes de qualquer arquivo do motor (mesma ordem da fachada `index.ts`).
import './shims/dataDir';
import REGISTRY, { type EntradaDoRegistro } from 'open-sse/providers/registry/index.js';
import { getCapabilitiesForModel } from 'open-sse/providers/capabilities.js';
import { getPricingForModel } from 'open-sse/providers/pricing.js';
import { TTS_MODELS_CONFIG } from 'open-sse/config/ttsModels.js';
import { fluxoDoLogin } from './oauth';

export type TipoDoProvedor = 'oauth' | 'apikey' | 'free' | 'local' | 'webCookie';
export type ServicoDoModeloDeMidia = 'fala' | 'transcricao';
/** `oauth` = login pela conta da assinatura (navegador ou código de dispositivo), conduzido por `src/upstream/oauth.ts`. */
export type MetodoDeConexao = 'chave' | 'servidor-local' | 'sem-credencial' | 'oauth';

export type ItemDoCatalogo = {
  /** Id do provedor no motor (vai em `Provider.upstreamId`). */
  upstreamId: string;
  /** Prefixo que o cliente usa (`cc/claude-opus-5-5`); vira o id do provedor no Marreira Router. */
  prefixo: string;
  /** Como o 9router chama o provedor (id, `alias`, `uiAlias`): os combos e modelos próprios dele citam o `alias`. */
  apelidos: string[];
  nome: string;
  tipo: TipoDoProvedor;
  cor: string | null;
  site: string | null;
  /** Aviso de risco (assinatura usada fora do app oficial) ou de descontinuação, em pt-BR. */
  aviso: string | null;
  /** Como dá para conectar uma conta por este painel hoje. Vazio = só pela importação, por enquanto. */
  metodos: MetodoDeConexao[];
  /** Por que ainda não conecta pelo painel (null quando conecta). */
  pendente: string | null;
  /** `servico` só em provedor só de mídia: o modelo é de fala (TTS) ou de transcrição (STT). */
  modelos: { id: string; nome: string; servico?: ServicoDoModeloDeMidia }[];
  /** O provedor aceita qualquer id de modelo (a lista é só sugestão). */
  repassaModelos: boolean;
  /** Só mídia (fala, transcrição…): não conversa. O teste da conta e a sondagem usam o teste sem custo do serviço. */
  soMidia: boolean;
};

const LOCAIS = new Set(['ollama-local', 'local-device']);
/**
 * Provedores SÓ de mídia que o painel conecta. Entram um a um, conferidos de ponta a ponta (rota, teste da conta,
 * sondagem): o motor tem dezenas (Deepgram, Voyage, Stability…), e cada um traz o próprio jeito de testar a chave.
 */
const MIDIA_CONFERIDA = new Set(['elevenlabs']);
const ehSoMidia = (e: EntradaDoRegistro) => !!e.serviceKinds && !e.serviceKinds.includes('llm');
const FORMULARIO_PROPRIO = new Set(['azure', 'bedrock', 'bedrock-xai', 'vertex', 'vertex-partner']);

const AVISO_DE_RISCO =
  'Usa a sessão de uma assinatura fora do app oficial. O provedor pode restringir ou banir a conta: use por sua conta e risco, e nunca para revenda.';

function tipoDe(e: EntradaDoRegistro): TipoDoProvedor {
  if (LOCAIS.has(e.id)) return 'local';
  if (e.category === 'webCookie') return 'webCookie';
  if (e.category === 'free') return 'free';
  if (e.category === 'oauth') return 'oauth';
  return 'apikey';
}

function metodosDe(e: EntradaDoRegistro): { metodos: MetodoDeConexao[]; pendente: string | null } {
  if (e.noAuth) return { metodos: ['sem-credencial'], pendente: null };
  if (e.id === 'ollama-local') return { metodos: ['servidor-local'], pendente: null };
  if (LOCAIS.has(e.id)) return { metodos: [], pendente: 'Conexão com o dispositivo local ainda não está neste painel.' };
  if (FORMULARIO_PROPRIO.has(e.id) || e.credentialForm) return { metodos: [], pendente: 'Pede campos próprios (região, projeto ou credencial de nuvem); chega numa próxima versão.' };
  if (e.category === 'webCookie') return { metodos: [], pendente: 'Sessão por cookie ainda não está neste painel.' };
  const aceitaChave = e.authModes ? e.authModes.includes('apikey') : !e.oauth && e.authType !== 'oauth';
  const login = (e.oauth || e.authType === 'oauth' || e.authModes?.includes('oauth') || e.category === 'oauth') && fluxoDoLogin(e.id) !== null;
  const metodos: MetodoDeConexao[] = [...(login ? (['oauth'] as const) : []), ...(aceitaChave ? (['chave'] as const) : [])];
  if (metodos.length) return { metodos, pendente: null };
  return { metodos: [], pendente: 'O login desta conta usa um fluxo próprio que ainda não está neste painel. Por enquanto, entra pela importação do 9router.' };
}

function modelosDe(e: EntradaDoRegistro): ItemDoCatalogo['modelos'] {
  if (ehSoMidia(e)) return modelosDeMidia(e);
  return (e.models ?? [])
    .map((m) => (typeof m === 'string' ? { id: m } : m))
    .filter((m) => !('kind' in m) || !m.kind || m.kind === 'llm')
    .filter((m) => !('type' in m) || !m.type || m.type === 'llm')
    .map((m) => ({ id: m.id, nome: ('name' in m && m.name) || m.id }));
}

/**
 * Provedor só de mídia: os de transcrição da lista principal do registro e os de FALA da lista escolhível do motor
 * (`TTS_MODELS_CONFIG`). O `ttsConfig.models` do registro traz só o padrão: no ElevenLabs, 1 dos 6 modelos de fala.
 */
function modelosDeMidia(e: EntradaDoRegistro): ItemDoCatalogo['modelos'] {
  const tts = e.ttsConfig as { models?: EntradaDoRegistro['models'] } | undefined;
  const fala = [...(TTS_MODELS_CONFIG[e.id]?.models ?? []), ...(tts?.models ?? [])];
  const porId = new Map<string, ItemDoCatalogo['modelos'][number]>();
  for (const bruto of [...(e.models ?? []), ...fala]) {
    const m = typeof bruto === 'string' ? { id: bruto } : bruto;
    const tipo = ('kind' in m && m.kind) || ('type' in m && m.type);
    const servico: ServicoDoModeloDeMidia = tipo === 'stt' ? 'transcricao' : 'fala';
    if (!porId.has(m.id)) porId.set(m.id, { id: m.id, nome: ('name' in m && m.name) || m.id, servico });
  }
  return [...porId.values()];
}

let cache: ItemDoCatalogo[] | null = null;

/** Provedores do registro, em ordem alfabética: os de modelo de linguagem e os só de mídia conferidos. Sem os escondidos. */
export function catalogoDeProvedores(): ItemDoCatalogo[] {
  cache ??= REGISTRY.filter((e) => !e.hidden && (!ehSoMidia(e) || MIDIA_CONFERIDA.has(e.id)))
    .map((e): ItemDoCatalogo => {
      const risco = e.display?.deprecationNotice === 'RISK_NOTICE';
      return {
        upstreamId: e.id,
        prefixo: e.uiAlias || e.alias,
        apelidos: [...new Set([e.id, e.alias, e.uiAlias].filter((a): a is string => Boolean(a)))],
        nome: e.display?.name ?? e.id,
        tipo: tipoDe(e),
        cor: e.display?.color && /^#[0-9a-f]{6}$/i.test(e.display.color) ? e.display.color : null,
        site: e.display?.website ?? null,
        aviso: risco ? AVISO_DE_RISCO : e.display?.deprecated ? 'Marcado como descontinuado pelo motor do 9router.' : null,
        ...metodosDe(e),
        modelos: modelosDe(e),
        repassaModelos: Boolean(e.passthroughModels),
        soMidia: ehSoMidia(e),
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return cache;
}

/** O item pelo nome que o 9router usa em combos e modelos próprios (`ag`, `deepseek`, `antigravity`). */
export function itemPeloApelido(apelido: string): ItemDoCatalogo | null {
  return catalogoDeProvedores().find((i) => i.apelidos.includes(apelido)) ?? null;
}

export function itemDoCatalogo(upstreamId: string): ItemDoCatalogo | null {
  return catalogoDeProvedores().find((i) => i.upstreamId === upstreamId) ?? null;
}

/**
 * O serviço de um modelo de provedor só de mídia: o que o catálogo diz, senão fala (a lista ao vivo do ElevenLabs só
 * traz modelos de fala). `null` = provedor de conversa.
 */
export function servicoDoModelo(upstreamId: string, modelo: string): ServicoDoModeloDeMidia | null {
  const item = itemDoCatalogo(upstreamId);
  if (!item?.soMidia) return null;
  return item.modelos.find((m) => m.id === modelo)?.servico ?? (/^scribe/.test(modelo) ? 'transcricao' : 'fala');
}

/**
 * Referência de um modelo no motor do 9router, para completar o catálogo: preço por milhão (entrada e saída), contexto e
 * capacidades. `null` quando o motor não conhece o PREÇO: aí o modelo não entra no catálogo, e o custo fica "sem preço"
 * em vez de um zero inventado. `provedor` é o prefixo (o alias do 9router, como as tabelas do motor usam).
 */
export function referenciaDoModelo(provedor: string, modelo: string): { precoEntrada: number; precoSaida: number; contexto: number; capacidades: string[] } | null {
  const preco = getPricingForModel(provedor, modelo);
  if (!preco || !Number.isFinite(preco.input) || !Number.isFinite(preco.output)) return null;
  const caps = getCapabilitiesForModel(provedor, modelo);
  return {
    precoEntrada: preco.input,
    precoSaida: preco.output,
    contexto: caps.contextWindow > 0 ? caps.contextWindow : 200_000,
    capacidades: [caps.tools ? 'tools' : null, caps.vision ? 'vision' : null, caps.reasoning ? 'reasoning' : null].filter((c): c is string => c !== null),
  };
}

/** Família pelo começo do id (`claude-opus-5-5` → `claude`, `gpt-5.5` → `gpt`); o painel agrupa por ela. */
export function familiaDoModelo(modelo: string): string {
  return /^[a-z]+/i.exec(modelo.split('/').pop() ?? modelo)?.[0]?.toLowerCase() ?? 'outros';
}
