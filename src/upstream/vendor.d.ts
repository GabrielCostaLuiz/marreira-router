// Tipos das partes do motor do 9router (`vendor/9router/open-sse`, JS sem tipos) que o nosso código usa.
// Só o que a fachada (`src/upstream/index.ts`) importa; o resto do motor continua sendo JS opaco.

declare module 'open-sse/index.js' {}

declare module 'open-sse/translator/formats.js' {
  export const FORMATS: {
    OPENAI: 'openai';
    OPENAI_RESPONSES: 'openai-responses';
    OPENAI_RESPONSE: 'openai-response';
    CLAUDE: 'claude';
    GEMINI: 'gemini';
    GEMINI_CLI: 'gemini-cli';
    VERTEX: 'vertex';
    CODEX: 'codex';
    ANTIGRAVITY: 'antigravity';
    KIRO: 'kiro';
    CURSOR: 'cursor';
    OLLAMA: 'ollama';
    COMMANDCODE: 'commandcode';
  };
  export function detectFormatByEndpoint(pathname: string, body: unknown): string | null;
}

declare module 'open-sse/handlers/chatCore.js' {
  /** Logger que o motor recebe. Todos os métodos são opcionais do lado dele (`log?.warn?.(...)`). */
  export type LogDoMotor = {
    debug?: (tag: string, msg: string, extra?: unknown) => void;
    info?: (tag: string, msg: string, extra?: unknown) => void;
    warn?: (tag: string, msg: string, extra?: unknown) => void;
    error?: (tag: string, msg: string, extra?: unknown) => void;
    line?: (reqTag: string, icon: string, msg: string) => void;
    errorLine?: (reqTag: string, icon: string, msg: string) => void;
  };

  /** Credenciais de UMA conta, no formato do 9router. */
  export type CredenciaisDoMotor = {
    apiKey?: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: string;
    projectId?: string;
    copilotToken?: string;
    providerSpecificData?: Record<string, unknown>;
    [campo: string]: unknown;
  };

  export type ArgumentosDoChatCore = {
    body: Record<string, unknown>;
    modelInfo: { provider: string; model: string };
    credentials: CredenciaisDoMotor;
    log?: LogDoMotor;
    clientRawRequest?: { endpoint: string; body: unknown; headers: Record<string, string> };
    connectionId?: string;
    userAgent?: string;
    apiKey?: string | null;
    sourceFormatOverride?: string | null;
    onCredentialsRefreshed?: (novas: CredenciaisDoMotor) => Promise<void> | void;
    onRequestSuccess?: () => Promise<void> | void;
    onDisconnect?: () => void;
    providerThinking?: { mode?: string } | null;
    providerOverrides?: Record<string, unknown> | null;
    /** Instrução de resposta concisa, acrescentada ao system (o `caveman` do RTK). */
    cavemanEnabled?: boolean;
    cavemanLevel?: 'lite' | 'full' | 'ultra';
    /** Patch 005: cancela o pedido ao provedor (cliente que saiu, prazo do estágio vencido). */
    signal?: AbortSignal;
  };

  export type ResultadoDoChatCore =
    | { success: true; response: Response }
    | { success: false; status: number; error: string; response?: Response; resetsAtMs?: number | null };

  export function handleChatCore(args: ArgumentosDoChatCore): Promise<ResultadoDoChatCore>;
}

declare module 'open-sse/utils/sessionManager.js' {
  export function resolveSessionIdentity(opts: {
    headers?: Record<string, string>;
    body?: unknown;
    connectionId?: string;
    workspaceId?: string;
    scope?: string;
  }): { sessionId: string; ephemeral: boolean };
}

declare module 'open-sse/executors/index.js' {
  import type { CredenciaisDoMotor, LogDoMotor } from 'open-sse/handlers/chatCore.js';

  export type ExecutorDoMotor = {
    noAuth: boolean;
    /** Endereço da conversa para o modelo (o compatível lê o endereço em `providerSpecificData.baseUrl`). */
    buildUrl(model: string, stream: boolean, urlIndex?: number, credentials?: CredenciaisDoMotor | null): string | Promise<string>;
    /** Cabeçalhos com a autenticação de cada provedor (Bearer, x-api-key, x-goog-api-key…). */
    buildHeaders(credentials: CredenciaisDoMotor, stream?: boolean, url?: string, model?: string): Record<string, string> | Promise<Record<string, string>>;
    /** Token perto de expirar (pela antecedência de cada provedor). */
    needsRefresh(credentials: CredenciaisDoMotor): boolean;
    /** Renova o token; null quando o provedor não renova ou a renovação falhou. */
    refreshCredentials(credentials: CredenciaisDoMotor, log?: LogDoMotor): Promise<Record<string, unknown> | null>;
  };

  export function getExecutor(provider: string): ExecutorDoMotor;
}

declare module 'open-sse/providers/registry/index.js' {
  /** Uma entrada do registro de provedores do 9router (só os campos que o catálogo do painel lê). */
  export type EntradaDoRegistro = {
    id: string;
    alias: string;
    uiAlias?: string;
    category: 'oauth' | 'apikey' | 'free' | 'freeTier' | 'webCookie';
    display?: { name?: string; color?: string; website?: string; deprecated?: boolean; deprecationNotice?: string };
    models?: Array<string | { id: string; name?: string; kind?: string; type?: string }>;
    serviceKinds?: string[];
    hidden?: boolean;
    noAuth?: boolean;
    authType?: string;
    authModes?: string[];
    oauth?: unknown;
    hasOAuth?: boolean;
    credentialForm?: unknown;
    /** Transporte: `validateUrl` (confere a chave, quase sempre a rota de modelos) e `modelsUrl` (lista de modelos). */
    transport?: { baseUrl?: string; validateUrl?: string; modelsUrl?: string; format?: string };
    passthroughModels?: boolean;
    regions?: unknown;
    /** Configuração de fala (TTS) e de transcrição (STT), para provedores de voz como o ElevenLabs. */
    ttsConfig?: Record<string, unknown>;
    sttConfig?: Record<string, unknown>;
    /** Busca na web: API própria (`searchConfig`) ou uma conversa com busca embutida (`searchViaChat`). */
    searchConfig?: Record<string, unknown>;
    searchViaChat?: Record<string, unknown>;
    /** Vídeo: jobs assíncronos (POST cria, GET consulta). */
    videoConfig?: Record<string, unknown>;
  };
  const REGISTRY: EntradaDoRegistro[];
  export default REGISTRY;
}

declare module 'open-sse/providers/pricing.js' {
  /** US$ por milhão de tokens. */
  export type PrecoDoMotor = { input: number; output: number; cached?: number; reasoning?: number; cache_creation?: number };
  /** `provider` é o alias do 9router (`cc`, `gh`); `null` quando o motor não conhece o preço. */
  export function getPricingForModel(provider: string | null, model: string): PrecoDoMotor | null;
}

declare module 'open-sse/providers/capabilities.js' {
  export type CapacidadesDoMotor = { vision: boolean; tools: boolean; reasoning: boolean; contextWindow: number; maxOutput: number; [outra: string]: unknown };
  /** Sempre devolve algo: o que não é conhecido cai no piso (`DEFAULT_CAPABILITIES`, 200 mil de contexto). */
  export function getCapabilitiesForModel(provider: string | null, model: string): CapacidadesDoMotor;
  export function isGemini4Model(model: string): boolean;
}

declare module 'open-sse/config/ttsModels.js' {
  /** Modelos de fala de cada provedor (a lista escolhível; o `ttsConfig` do registro só traz o padrão). */
  export const TTS_MODELS_CONFIG: Record<string, { models?: Array<{ id: string; name?: string; type?: string }> } | undefined>;
}

declare module 'open-sse/config/providers.js' {
  /** Configuração de transporte de cada provedor (só o que a fachada lê). */
  export const PROVIDERS: Record<string, { format?: string; quirks?: Record<string, unknown> } | undefined>;
}

declare module 'open-sse/config/providerModels.js' {
  /** Apelido de cada provedor nas tabelas de modelos (`claude` → `cc`). */
  export const PROVIDER_ID_TO_ALIAS: Record<string, string | undefined>;
  /** Formato próprio do modelo, quando o provedor tem modelos que falam formatos diferentes. */
  export function getModelTargetFormat(alias: string, model: string): string | null | undefined;
  /** Formatos de cliente que o modelo declara aceitar (sem declaração, todos). */
  export function getModelSupportedFormats(alias: string, model: string): string[] | null | undefined;
}

declare module 'open-sse/utils/clientDetector.js' {
  /** A ferramenta que mandou o pedido (Claude Code, Codex, Gemini CLI, Antigravity), pelos cabeçalhos. */
  export function detectClientTool(headers: Record<string, string>, body: unknown): string | null;
  /** Ferramenta e provedor da mesma casa: o corpo vai sem tradução nem filtro. */
  export function isNativePassthrough(clientTool: string | null, provider: string): boolean;
}

declare module 'open-sse/services/provider.js' {
  /** Formato que o provedor fala (`claude`, `openai`, `openai-responses`, `antigravity`…). */
  export function getTargetFormat(provider: string, credentials?: unknown): string;
  /** Transporte do provedor que fala o formato do cliente, quando ele tem vários (DeepSeek: OpenAI e Claude). */
  export function resolveTransport(provider: string, sourceFormat: string): { format: string } | null;
}

declare module '@/lib/oauth/providers/index.js' {
  /** Um provedor de login do 9router (só o que a fachada lê). */
  export function getProvider(nome: string): { flowType: string };
  export function getProviderNames(): string[];
  export function generateAuthData(
    nome: string,
    redirectUri: string | null,
    meta?: Record<string, unknown>,
  ): Promise<{ authUrl: string | null; state: string; codeVerifier: string; codeChallenge: string; redirectUri: string | null; flowType: string }>;
  export function exchangeTokens(nome: string, code: string, redirectUri: string, codeVerifier: string, state: string, meta?: Record<string, unknown>): Promise<Record<string, unknown>>;
  export function requestDeviceCode(nome: string, codeChallenge?: string, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  export function pollForToken(
    nome: string,
    deviceCode: string,
    codeVerifier: string | null,
    extraData?: Record<string, unknown>,
  ): Promise<{ success: boolean; tokens?: Record<string, unknown>; error?: string; errorDescription?: string; pending?: boolean; fatal?: boolean }>;
}

declare module 'open-sse/services/usage.js' {
  /** Uma janela de cota como cada leitor do motor devolve (os campos variam: percentual, usado/total ou ilimitada). */
  export type JanelaDoMotor = { used?: unknown; total?: unknown; remaining?: unknown; remainingPercentage?: unknown; resetAt?: unknown; unlimited?: unknown };
  /** Lê a cota da conta na API do provedor. Sem leitor para o provedor (ou sem dado), devolve só `message`. */
  export function getUsageForProvider(
    connection: Record<string, unknown> & { provider: string },
    proxyOptions?: unknown,
    options?: { force?: boolean },
  ): Promise<{ plan?: unknown; quotas?: Record<string, JanelaDoMotor>; message?: string; resetCredits?: unknown } | null | undefined>;

  /** Os resets de limite guardados na conta do Codex, com a validade de cada um (`credits`). */
  export function getCodexRateLimitResetCredits(
    accessToken: string,
    proxyOptions?: unknown,
    providerSpecificData?: unknown,
  ): Promise<{ availableCount: number; credits: Array<{ status: string; grantedAt: string | null; expiresAt: string | null }> }>;

  /** GASTA um reset do Codex. O mesmo `redeemRequestId` repetido não gasta outro (o provedor devolve `already_redeemed`). */
  export function consumeCodexRateLimitResetCredit(
    accessToken: string,
    redeemRequestId: string,
    proxyOptions?: unknown,
    providerSpecificData?: unknown,
  ): Promise<{ ok: boolean; noCredit: boolean; status: number; code: string | null; windowsReset: number; message: string | null }>;
}

declare module 'open-sse/services/usage/claude.js' {
  /** O bloco `cedar_ember` da resposta de uso do Claude, já sem o que não dá para usar; null = a conta não tem o recurso. */
  export function parseClaudeResetGrants(bloco: unknown): object | null;
}

// Serviços de mídia do motor: mesma forma de resultado do handleChatCore ({ success, response } ou o erro).
declare module 'open-sse/handlers/embeddingsCore.js' {
  import type { CredenciaisDoMotor, LogDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  /** O uso vem junto do resultado (o motor não o relata pelo usageDb nos embeddings). */
  export type ResultadoDosEmbeddings = ResultadoDoChatCore & { usage?: { prompt_tokens?: number; total_tokens?: number } | null };
  export function handleEmbeddingsCore(args: {
    body: Record<string, unknown>;
    modelInfo: { provider: string; model: string };
    credentials: CredenciaisDoMotor;
    log?: LogDoMotor;
    onCredentialsRefreshed?: (novas: CredenciaisDoMotor) => Promise<void> | void;
  }): Promise<ResultadoDosEmbeddings>;
}

declare module 'open-sse/handlers/imageGenerationCore.js' {
  import type { CredenciaisDoMotor, LogDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  export function handleImageGenerationCore(args: {
    body: Record<string, unknown>;
    modelInfo: { provider: string; model: string };
    credentials: CredenciaisDoMotor;
    log?: LogDoMotor;
    onCredentialsRefreshed?: (novas: CredenciaisDoMotor) => Promise<void> | void;
  }): Promise<ResultadoDoChatCore>;
}

declare module 'open-sse/handlers/search/index.js' {
  import type { EntradaDoRegistro } from 'open-sse/providers/registry/index.js';
  import type { CredenciaisDoMotor, LogDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  /** O formato dos resultados é o normalizado do motor (`results[]` com título, URL, trecho, posição e citação). */
  export function handleSearchCore(args: {
    body: Record<string, unknown>;
    provider: EntradaDoRegistro;
    providerConfig?: Record<string, unknown>;
    credentials: CredenciaisDoMotor;
    log?: LogDoMotor;
  }): Promise<ResultadoDoChatCore>;
}

declare module 'open-sse/handlers/videoCore.js' {
  import type { CredenciaisDoMotor, LogDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  /** Criação de um job de vídeo (`action`) ou consulta (`requestId`); a resposta do provedor volta como veio. */
  export function handleVideoProxyCore(args: {
    provider: string;
    action?: 'generations' | 'edits' | 'extensions' | null;
    requestId?: string | null;
    rawBody?: string | null;
    contentType?: string | null;
    credentials: CredenciaisDoMotor;
    signal?: AbortSignal;
    log?: LogDoMotor;
    onCredentialsRefreshed?: (novas: CredenciaisDoMotor) => Promise<void> | void;
  }): Promise<ResultadoDoChatCore>;
}

declare module 'open-sse/handlers/ttsCore.js' {
  import type { CredenciaisDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  export function handleTtsCore(args: {
    provider: string;
    model: string;
    input: string;
    credentials: CredenciaisDoMotor;
    responseFormat?: string;
    language?: string;
    style?: string;
    options?: Record<string, unknown>;
  }): Promise<ResultadoDoChatCore>;
}

declare module 'open-sse/handlers/sttCore.js' {
  import type { CredenciaisDoMotor, ResultadoDoChatCore } from 'open-sse/handlers/chatCore.js';
  export function handleSttCore(args: {
    provider: string;
    model: string;
    formData: FormData;
    credentials: CredenciaisDoMotor;
    sttConfig: Record<string, unknown> | undefined;
    transport?: string;
    signal?: AbortSignal;
  }): Promise<ResultadoDoChatCore>;
}

// Quem faz cada serviço de mídia no motor (o mesmo teste que os handlers fazem antes de chamar).
declare module 'open-sse/handlers/embeddingProviders/index.js' {
  export function getEmbeddingAdapter(provider: string): unknown;
}
declare module 'open-sse/handlers/imageProviders/index.js' {
  export function isImageProvider(provider: string): boolean;
}
declare module 'open-sse/handlers/ttsProviders/index.js' {
  export function getTtsAdapter(provider: string): unknown;
}

declare module '@/shared/utils/ssrfGuard.js' {
  /** Lança se o host (literal) é interno: loopback, rede privada, link-local, CGNAT, `.local`/`.internal`. */
  export function assertPublicUrl(url: string): void;
  /** O mesmo, resolvendo o nome no DNS: nome que aponta para endereço interno também lança. */
  export function assertPublicUrlResolved(url: string): Promise<void>;
}

// ─── RTK (só o que `src/upstream/rtk.ts` e o teste dele usam) ─────────

declare module 'open-sse/rtk/constants.js' {
  export const LS_NOISE_DIRS: string[];
}
declare module 'open-sse/rtk/filters/find.js' {
  export function find(texto: string): string;
}
declare module 'open-sse/rtk/filters/gitDiff.js' {
  export function gitDiff(texto: string): string;
}
declare module 'open-sse/rtk/filters/gitLog.js' {
  export function gitLog(texto: string): string;
}
declare module 'open-sse/rtk/filters/grep.js' {
  export function grep(texto: string): string;
}
declare module 'open-sse/rtk/filters/ls.js' {
  export function ls(texto: string): string;
}
declare module 'open-sse/rtk/filters/searchList.js' {
  export const SEARCH_LIST_HEADER_RE: RegExp;
  export function searchList(texto: string): string;
}
declare module 'open-sse/rtk/filters/smartTruncate.js' {
  export function smartTruncate(texto: string): string;
}
declare module 'open-sse/rtk/filters/gitStatus.js' {
  export function gitStatus(texto: string): string;
}
declare module 'open-sse/rtk/filters/tree.js' {
  export function tree(texto: string): string;
}
declare module 'open-sse/rtk/filters/buildOutput.js' {
  export function buildOutput(texto: string): string;
}

declare module 'open-sse/translator/index.js' {
  /** Traduz o corpo do formato do cliente para o do provedor (só o teste de anexos chama direto). */
  export function translateRequest(origem: string, destino: string, modelo: string, corpo: Record<string, unknown>, stream: boolean, credenciais: unknown, provedor: string, log: unknown): unknown;
}
