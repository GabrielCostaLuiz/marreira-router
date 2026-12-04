import type { TextosDaSkill } from '../pt/skill';

const ERROS: string[][] = [
  ['400', '`corpo_invalido`, `modelo_ausente`', 'The body is not a JSON object, or `model` is missing. Fix the request; retrying does not help.'],
  ['400', '`anexo_sem_suporte`', 'The request carries an image, a PDF/file or audio and no model on the route receives it through this API format. Check each model’s `attachments` in `GET /v1/models`; change the model or the format, or drop the attachment. An attachment in the conversation history counts too.'],
  ['400', '`schema_sem_garantia`', 'It asked for JSON schema output and no account in the route guarantees the schema natively. Change the model or drop the schema.'],
  ['400', '`servico_sem_provedor`', 'Embeddings, image or audio with a model whose provider does not offer the service. Use `prefix/model` from a provider that does.'],
  ['413', '`corpo_grande`', 'The body is over the router’s cap: 64 MB for a JSON request, 100 MB for transcription audio. Make the request smaller; retrying does not help.'],
  ['400/413', 'provider message', 'Context overflow (`prompt is too long`): the provider’s message comes through as is. Compact the conversation and send it again.'],
  ['401', '`chave_invalida`, `chave_revogada`, `chave_expirada`', 'The router key is not valid. Ask the administrator for another; do not retry with the same one.'],
  ['402', '`orcamento_esgotado`, `upstream_quota`', 'The key hit its spending cap for the day or the month, or every account on the route is out of credit at the provider (the message says which). Retrying does not help: the administrator adds credit at the provider.'],
  ['403', '`modelo_fora_da_chave`, `seletor_recusado`, `ip_recusado`, `diagnostico_desligado`', 'The key does not allow this model, does not let you choose the account, does not accept this IP or does not have diagnostics on.'],
  ['403', '`elevenlabs_desligado`, `elevenlabs_so_geracao`', 'The key does not have the native ElevenLabs API on, or it only generates and reads (creating, changing or deleting takes the "Everything" level). The administrator changes it on the key.'],
  ['400/413', '`caminho_invalido`, `corpo_grande`', 'On the native ElevenLabs API: the path must start with the version (`/v1/elevenlabs/v1/...`), and the body is capped at 100 MB.'],
  ['404', '`modelo_desconhecido`, `provedor_desconhecido`, `combo_desconhecido`', 'Nobody serves that name. List with `GET /v1/models` and use one of the ids.'],
  ['429', '`limite_da_chave`, `conta_ocupada`, `upstream_quota`', 'Per-minute limit of the key, every account on the route at its concurrent-request limit, or quota exhausted on every account. Wait for `Retry-After` (seconds) and retry.'],
  ['502/504', '`upstream_5xx`, `upstream_timeout`', 'The provider failed or did not respond on any account the router tried. Retrying later usually works.'],
  ['503', '`sem_rota`, `upstream_auth`, `combo_inativo`', 'No account available right now (cooling down, signed out, combo turned off). Wait for `Retry-After`. A credential refused AT THE PROVIDER comes back as 503, never 401: your router key is still valid.'],
];

export const skill = {
  documento: ({ host, base, v1, tabela, bloco, rotas, seletor, cabecalhos, perfil, colar }) => `---
name: marreira-router
description: How to use the Marreira Router at ${host} (AI router compatible with OpenAI, Anthropic and Gemini, over many accounts from many providers). Use it when pointing Claude Code, Codex, OpenCode, Gemini CLI, Cursor, Cline or an SDK at this router; when choosing a model, combo or account; when reading the X-MR-* headers; and when making sense of an error it returned.
---

# Marreira Router at ${host}

A single endpoint that speaks the OpenAI, Anthropic and Gemini formats and decides, on every request, which account of
which provider serves it (subscription, API key, local server), moving to another account by itself when one fails. To
your code it is like calling the official API: only the address and the key change.

- **API address:** \`${v1}\` (OpenAI and compatible). Anthropic SDK and Claude Code: \`${base}\` (they add \`/v1\`). Google SDK and Gemini CLI: \`${base}\` (they add \`/v1beta\`).
- **Health:** \`GET ${base}/api/health\` (public): \`200\` with \`{"status":"ok"}\` or \`503\`.

## Key

The key starts with \`mr_live_\` and is created in the router panel (API keys) by whoever administers it. It is shown only
once: if you do not have the key, ask that person. Each key has its own reach (which accounts, which models, limits and
budget), so two keys may see different model lists.

It goes in one of these headers (all of them work on any route):

${tabela(['Header', 'Who uses it'], [['`Authorization: Bearer mr_live_…`', 'OpenAI, Codex, Cursor, OpenCode, most tools'], ['`x-api-key: mr_live_…`', 'Anthropic, Claude Code'], ['`x-goog-api-key: mr_live_…`', 'Google, Gemini CLI'], ['`xi-api-key: mr_live_…`', 'ElevenLabs SDK']])}

Rules for the agent: the key comes in through an environment variable (\`MR_KEY\`) or a file outside the repository, never
in a versioned file, a command that stays in the shell history or a reply. Do not write the tool's global configuration
(\`~/.claude/settings.json\`, \`~/.codex/config.toml\`, \`~/.gemini/settings.json\`): use an isolated profile, as in the steps below.

## First test

${bloco('bash', `export MR_KEY="mr_live_…"   # the key you were given

# What this key can call right now (ids for the "model" field)
curl -s ${v1}/models -H "Authorization: Bearer $MR_KEY"

# One question, OpenAI format (without "stream", the response is JSON)
curl -s ${v1}/chat/completions \\
  -H "Authorization: Bearer $MR_KEY" -H "content-type: application/json" \\
  -d '{"model":"ID-FROM-THE-LIST","messages":[{"role":"user","content":"Say hello"}]}' -i`)}

In the response headers, \`X-MR-Served\` tells which account and which model served it.

## Routes

${tabela(['Method', 'Route', 'Format', 'Note'], rotas)}

## Models

- **\`GET /v1/models\` is the source of truth:** it lists only what your key may call and that has an account serving right now. Do not make up an id. Before sending an image, a PDF or audio, check the model’s \`attachments\`: \`image\`, \`pdf\` and \`audio\` say through which API formats each one arrives (empty = it does not).
- **\`prefix/model\`** (\`cc/claude-opus-5-5\`, \`cx/gpt-5.5\`): the prefix is the provider. Without a prefix, the router looks for whoever serves the model.
- **Combo or virtual model name** (created in the panel): the router walks through its stages, changing account or model only when the combo says so, and always tells you in \`X-MR-Served\` and \`X-MR-Route\`.
- **The \`[1m]\` suffix** (Claude Code's context marker) may be sent: the router strips it before choosing the account.
- **Choosing the account** (only if the key allows choosing accounts; otherwise, 403 \`seletor_recusado\`):

${tabela(['Requested model', 'Effect'], seletor)}

## X-MR-* headers

${tabela(['Header', 'Direction', 'Example', 'Effect'], cabecalhos)}

To keep a long conversation on the same account (and in the provider's prompt cache), always send the same
\`X-MR-Session\` (Claude Code already sends its own). The router never passes your key, cookies or the \`X-MR-*\` headers on
to the provider.

## How the router behaves

- **Streaming only with \`"stream": true\`.** Without the field, the response is a whole JSON (as the OpenAI and Anthropic specs say). On \`/v1/messages\` without streaming, the response is an Anthropic \`Message\`.
- **Keep-alive while streaming:** during long reasoning, \`event: ping\` (Anthropic) or \`: keep-alive\` comments (OpenAI) arrive every few seconds. SDKs ignore them; a hand-written SSE reader should too.
- **It changes account only before the first byte.** A failure in the middle of a stream reaches the client as is: retry the request.
- **Nothing is dropped silently:** images only go to a model with vision; a request larger than the model's context skips the account; a JSON schema goes in the provider's native field (\`X-MR-Schema: nativo\`) or the request gets a 400.
- **\`usage\` with a margin:** the returned \`usage\` has 2,000 extra tokens (room for the client to compact before overflowing). The real cost stays in the router's records.
- **Cancelling works:** closing the connection cancels the request to the provider (the record shows 499).

## Errors

The body comes in the client's format: OpenAI (the code below in \`error.code\`) for the rest, Anthropic on \`/v1/messages\`
and Google on \`/v1beta\` (on those two, the error type and the message, which states the reason). Every error carries
\`X-MR-Request-Id\`: that is what the administrator looks up in the panel (Requests).

${tabela(['HTTP', 'Code', 'What to do'], ERROS)}

## Pointing the tools here

Isolated profiles: each tool opens from its own folder under \`~/.marreira/\`, with the key in a separate file. Without
the profile variable, the tool opens as usual. Replace \`cc/claude-sonnet-5-5\` with an id from \`GET /v1/models\`.

### Claude Code

${perfil('claude-code')}

### Codex CLI

${perfil('codex')}

### OpenCode

${perfil('opencode')}

### Gemini CLI

${perfil('gemini-cli')}

### Paste-in tools (address, key and model in their own settings)

Base URL \`${v1}\`, the \`mr_live_…\` key and an id from \`GET /v1/models\`, wherever the tool takes an OpenAI-compatible API:

${colar.map((f) => `- **${f.nome}:** ${f.onde}.`).join('\n')}

### SDKs

${bloco('python', `import os

# OpenAI (Python)
from openai import OpenAI
client = OpenAI(base_url="${v1}", api_key=os.environ["MR_KEY"])

# Anthropic (Python): base WITHOUT /v1
from anthropic import Anthropic
client = Anthropic(base_url="${base}", api_key=os.environ["MR_KEY"])

# Google GenAI (Python): base WITHOUT /v1beta
from google import genai
client = genai.Client(api_key=os.environ["MR_KEY"], http_options={"base_url": "${base}"})`)}

${bloco('ts', `// OpenAI (TypeScript)
import OpenAI from 'openai';
const client = new OpenAI({ baseURL: '${v1}', apiKey: process.env.MR_KEY });

// Anthropic (TypeScript): base WITHOUT /v1
import Anthropic from '@anthropic-ai/sdk';
const claude = new Anthropic({ baseURL: '${base}', apiKey: process.env.MR_KEY });`)}

### Full ElevenLabs (native API)

Speech and transcription also go through the compatible routes (\`/v1/audio/*\`). Everything else in ElevenLabs (cloning
and designing voices, music, effects, voice changer, isolation, dubbing, agents, history) goes through
\`${v1}/elevenlabs\`, which forwards the official API call as is, with the router's account. It is the official SDK, with
just another address:

${bloco('python', `import os
from elevenlabs.client import ElevenLabs
client = ElevenLabs(base_url="${v1}/elevenlabs", api_key=os.environ["MR_KEY"])`)}

${bloco('ts', `import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
const eleven = new ElevenLabsClient({ baseUrl: '${v1}/elevenlabs', apiKey: process.env.MR_KEY });`)}

- The key needs the native API on: "Generate only" (read and generate) or "Everything" (also create and delete voices,
  dubs and agents). Without it, 403 \`elevenlabs_desligado\`.
- Voices, dubs and agents live in one ElevenLabs account. With more than one account, pin the account with
  \`X-MR-Accounts: <alias>\` (the key must let the client choose accounts). Only generation moves to another account when
  one fails.
- WebSocket does not go through (real-time text, real-time Scribe, talking to an agent). Ask through the router for the
  signed URL or the single-use token (\`/v1/convai/conversation/get-signed-url\`, \`/v1/single-use-token/...\`) and
  connect straight to ElevenLabs.
- Request errors (400, 404, 422) come back as ElevenLabs sent them. Usage is in account credits, which the panel shows.

## Debugging

1. Read \`X-MR-Served\`, \`X-MR-Route\` and \`X-MR-Attempts\` in the response: they tell who served it and how many attempts it took.
2. Keep the \`X-MR-Request-Id\` and hand it to the administrator: the panel shows the whole decision trace.
3. With **diagnostics** on for the key (a key option in the panel), \`X-MR-Dry-Run: 1\` returns the plan without calling
   any provider, and \`X-MR-Explain: 1\` returns the trace in the \`X-MR-Trace\` header (URL-escaped JSON).
4. \`GET ${base}/api/health\` tells whether the router and its database are up.
`,
} satisfies TextosDaSkill;
