// Respostas de erro no formato que cada cliente entende. O SDK da Anthropic (Claude Code) espera
// `{ type: "error", error: { type, message } }`; o do ElevenLabs, `{ detail: { status, message } }`; OpenAI, Codex e
// o resto esperam `{ error: { message, type, code } }`.
export type Endpoint = '/v1/chat/completions' | '/v1/messages' | '/v1/responses';

const TIPO_ANTHROPIC: Record<number, string> = {
  400: 'invalid_request_error',
  401: 'authentication_error',
  402: 'billing_error',
  403: 'permission_error',
  404: 'not_found_error',
  413: 'request_too_large',
  429: 'rate_limit_error',
  503: 'overloaded_error',
  529: 'overloaded_error',
};

const TIPO_OPENAI: Record<number, string> = {
  400: 'invalid_request_error',
  401: 'authentication_error',
  402: 'insufficient_quota',
  403: 'permission_denied',
  404: 'not_found_error',
  429: 'rate_limit_exceeded',
};

/** Formato Gemini (`google.rpc.Status`): `{ error: { code, message, status } }`. */
const STATUS_GOOGLE: Record<number, string> = {
  400: 'INVALID_ARGUMENT',
  401: 'UNAUTHENTICATED',
  402: 'RESOURCE_EXHAUSTED',
  403: 'PERMISSION_DENIED',
  404: 'NOT_FOUND',
  429: 'RESOURCE_EXHAUSTED',
  499: 'CANCELLED',
  500: 'INTERNAL',
  502: 'UNAVAILABLE',
  503: 'UNAVAILABLE',
  504: 'DEADLINE_EXCEEDED',
};

export function respostaDeErro(
  endpoint: Endpoint | string,
  http: number,
  mensagem: string,
  opcoes: { codigo?: string; cabecalhos?: Record<string, string> } = {},
): Response {
  const corpo =
    endpoint === '/v1/messages' || endpoint === '/v1/messages/count_tokens'
      ? { type: 'error', error: { type: TIPO_ANTHROPIC[http] ?? 'api_error', message: mensagem } }
      : endpoint.startsWith('/v1beta/')
        ? { error: { code: http, message: mensagem, status: STATUS_GOOGLE[http] ?? (http >= 500 ? 'INTERNAL' : 'FAILED_PRECONDITION') } }
        : endpoint === '/v1/elevenlabs'
          ? { detail: { status: opcoes.codigo ?? (http >= 500 ? 'server_error' : 'invalid_request'), message: mensagem } }
          : { error: { message: mensagem, type: TIPO_OPENAI[http] ?? (http >= 500 ? 'server_error' : 'invalid_request_error'), code: opcoes.codigo ?? null } };
  return Response.json(corpo, { status: http, headers: { 'Cache-Control': 'no-store', ...opcoes.cabecalhos } });
}
