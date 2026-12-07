import type { TextosDaApi } from '../pt/api';

export const api = {
  todosOsMetodos: 'Any',
  lacunas: { modelo: 'model', caminho: 'API path', id: 'video id' },

  rotas: {
    chat: { formato: 'OpenAI Chat', nota: 'The most widely accepted format: Cursor, Cline, OpenAI SDKs.' },
    responses: { formato: 'OpenAI Responses', nota: 'Codex CLI and newer OpenAI clients. Also /v1/responses/compact.' },
    messages: { formato: 'Anthropic', nota: 'Claude Code and the Anthropic SDK; without stream, returns a Message.' },
    contarTokens: { formato: 'Anthropic', nota: 'Local estimate, no provider call.' },
    embeddings: { formato: 'OpenAI Embeddings', nota: 'Text vectors. The model takes the prefix of a provider that does embeddings: openai/text-embedding-3-small.' },
    imagens: { formato: 'OpenAI Images', nota: 'Image generation, through a provider that generates images (prefix/model).' },
    fala: { formato: 'OpenAI Audio', nota: 'Text to speech (TTS): returns the audio. ElevenLabs: el/eleven_v4, with the voice id in voice (Test account lists the voices).' },
    transcricao: { formato: 'OpenAI Audio', nota: 'Audio to text (STT), as multipart/form-data: the file goes in file. ElevenLabs: el/scribe_v1.' },
    video: { formato: 'Video (async)', nota: 'Creates the video at the provider: body with prompt and model with the provider in front (openrouter/google/veo-3.1). Returns an id; poll GET /v1/videos/{id} until it completes.' },
    videoStatus: { formato: 'Video (async)', nota: 'The video progress (pending, in_progress, completed, failed…). Only the key that created the video can see it. When done, it brings the file addresses and the cost the provider reported.' },
    videoArquivo: { formato: 'Video (async)', nota: 'The finished video file (?index=0), downloaded from the provider with the account key and passed through: the account key never reaches the client.' },
    busca: { formato: 'Web search', nota: 'Body with query (and, if you want, max_results, search_type, country, language, time_range). Without model, the first account on the route that searches serves; glm/search or perplexity/search pick the provider.' },
    gemini: {
      formato: 'Gemini',
      nota: 'Google SDK and Gemini CLI, with the base WITHOUT /v1 (the SDK adds /v1beta); also :streamGenerateContent and :countTokens. Key in x-goog-api-key. Output JSON schema does not go through here yet: returns 400.',
    },
    elevenlabs: {
      formato: 'Native ElevenLabs',
      nota: 'Any ElevenLabs API call (voice cloning, music, effects, dubbing, agents…) with the router’s account: the official SDK points to the router address + /v1/elevenlabs, with the router key in xi-api-key. The key needs the "Generate only" or "Everything" level. WebSocket does not go through.',
    },
    modelos: { formato: 'List', nota: 'Only what the key may call and that has an account serving right now.' },
    saude: { formato: 'Health', nota: 'Public, with no sensitive data: database and uptime (200 or 503).' },
  },

  seletor: {
    provedor: { exemplo: 'cc/claude-opus-5-5', efeito: 'The provider’s strategy picks among the accounts the key reaches.' },
    conta: { exemplo: 'cc/claude-opus-5-5@main', efeito: 'Only the account main. If it fails, the request fails: it does not fall through to another.' },
    contas: { exemplo: 'cc/claude-opus-5-5@{main,team-b}', efeito: 'Only these two, with the strategy between them.' },
    etiqueta: { exemplo: 'gpt-5.5@tag:team', efeito: 'Any provider that serves the model, only accounts tagged team.' },
    menos: { exemplo: 'dev-heavy@!personal', efeito: 'The whole combo, minus the account personal.' },
  },

  sentido: { pedido: 'request', resposta: 'response' },
  cabecalhos: {
    'X-MR-Accounts': { exemplo: 'main,team-b', efeito: 'Accounts to use (same as model@account). The key must allow choosing accounts.' },
    'X-MR-Exclude': { exemplo: 'personal', efeito: 'Accounts to leave out (same as @!account).' },
    'X-MR-Strategy': { exemplo: 'least-used', efeito: 'Changes the selection strategy. The key must allow it.' },
    'X-MR-Session': { exemplo: 'repo-api#feat-42', efeito: 'Which conversation this is: keeps the session on the same account (prompt cache).' },
    'X-MR-Compress': { exemplo: 'off', efeito: 'Turns off compression and concise replies for this request. It only turns them off: what turns them on is the policy of the key, combo, provider or instance.' },
    'X-MR-Dry-Run': { exemplo: '1', efeito: 'Returns the plan (stages, candidates, excluded accounts and why) without calling a provider. Only for keys with diagnostics on (otherwise, 403).' },
    'X-MR-Explain': { exemplo: '1', efeito: 'Returns the decision trace in the X-MR-Trace header and the time of each phase in Server-Timing. Only for keys with diagnostics on.' },
    'X-MR-Request-Id': { exemplo: 'req_…', efeito: 'Record id: what to look up in Requests.' },
    'X-MR-Served': { exemplo: 'cc@main claude-opus-5-5', efeito: 'Account and model that served the request. A model change is never silent.' },
    'X-MR-Route': { exemplo: 'dev-heavy#2', efeito: 'Combo and stage that served the request.' },
    'X-MR-Attempts': { exemplo: '2', efeito: 'How many attempts the request took.' },
    'X-MR-Schema': {
      exemplo: 'nativo',
      efeito: 'On requests with a JSON schema: confirms it went in the provider’s structured output field. An account that does not guarantee the schema stays out of routing (the reason shows in the plan); if none guarantees it, the response is 400.',
    },
  },
} satisfies TextosDaApi;
