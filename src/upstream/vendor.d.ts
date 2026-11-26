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
  };

  export type ResultadoDoChatCore =
    | { success: true; response: Response }
    | { success: false; status: number; error: string; response?: Response; resetsAtMs?: number | null };

  export function handleChatCore(args: ArgumentosDoChatCore): Promise<ResultadoDoChatCore>;
}
