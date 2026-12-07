import type { TextosDoProxy } from '../pt/proxy';

/** 1st, 2nd, 3rd, 4th… 11th, 12th, 13th. */
function ordinal(n: number): string {
  const dezena = n % 100;
  return `${n}${dezena >= 11 && dezena <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

export const proxy = {
  rastro: {
    nativa: 'Native pass-through',
    desistiu: 'The client gave up',
    desistiuDetalhe: 'The connection closed before the response: the request to the provider was cancelled.',
    respondeuEm: (ms) => `Responded in ${ms} ms`,
    servidoPor: (conta) => `Served by ${conta}`,
    contaOcupada: 'Account at its concurrent-request limit: skipped, trying the next one.',
    novaTentativa: (conta) => `Retrying on ${conta}`,
    novaTentativaDetalhe: (n, de, erro) => `${ordinal(n)} of ${de} on the same account: a provider ${erro} error usually passes.`,
    avanca: 'Moves to the next stage',
    avancaDetalhe: (classe, estagio) => `Failure of type ${classe}, and stage ${estagio} allows moving on.`,
    nenhumaServiu: 'No attempt worked',
  },

  erros: {
    faltaChave: (onde) => `The Marreira Router API key is missing (${onde}).`,
    ondeVaiAChave: {
      gemini: 'x-goog-api-key header',
      elevenlabs: 'xi-api-key header, as the ElevenLabs SDK sends it, or Authorization: Bearer',
      padrao: 'Authorization: Bearer mr_live_… or x-api-key',
    },
    chaveInvalida: 'Invalid API key.',
    semChaveValida: 'A valid Marreira Router API key is missing (Authorization: Bearer mr_live_…, x-api-key or xi-api-key).',
    semChaveValidaGemini: 'A valid Marreira Router API key is missing (x-goog-api-key header).',
    corpoGrande: (mb) => `The request body is over ${mb} MB, the cap for a JSON request.`,
    audioGrande: (mb) => `The file is over ${mb} MB, the cap for transcription.`,
    corpoInvalido: 'The request body must be a JSON object.',
    transcricaoInvalida: 'Transcription comes as multipart/form-data: the audio in the "file" field and the model in "model".',
    consultaAusente: 'Search needs the text in the "query" field.',
    promptAusente: 'Video needs the description in the "prompt" field and the model with the provider in front, like openrouter/google/veo-3.1.',
    videoNaoEncontrado: 'Video not found for this key.',
    videoSemResposta: (status: number) => `The provider answered ${status} when the video was queried.`,
    videoNaoGuardado: (jobDoProvedor: string) => `The provider accepted the video (${jobDoProvedor}), but the router could not store it. Do not retry: the video is already being generated and billed to the account.`,
    diagnosticoDesligado: (chave) => `The key "${chave}" does not have diagnostics on (X-MR-Dry-Run and X-MR-Explain). Turn it on in API keys → Security.`,
    limite: (chave, limite) => `The key "${chave}" reached its ${limite}.`,
    limites: {
      conc: (max) => `limit of ${max} concurrent requests`,
      rpm: (max) => `limit of ${max} requests per minute`,
      tpm: (max) => `limit of ${max} tokens per minute`,
    },
    interno: 'Marreira Router internal failure while serving the request.',
    clienteDesistiu: 'The client closed the connection before the response.',
    nenhumaConta: 'No account available.',
    nenhumaAtendeu: (tentativas, conta, status, mensagem) =>
      `No account could serve the request (${tentativas} ${tentativas === 1 ? 'attempt' : 'attempts'}). Last one: ${conta} responded ${status} · ${mensagem}`,
  },

  gemini: {
    caminho: 'Expected path: /v1beta/models/{model}:generateContent, :streamGenerateContent or :countTokens.',
    metodo: (metodo) => `The method ${metodo} does not exist here: use generateContent, streamGenerateContent or countTokens.`,
  },

  elevenlabs: {
    nomeDoServico: 'the native ElevenLabs API',
    caminho: {
      falta: 'The ElevenLabs API path is missing after /v1/elevenlabs (example: /v1/elevenlabs/v1/voices).',
      invalido: 'Invalid path for the ElevenLabs API.',
      versao: 'The path starts with the ElevenLabs API version (v1 or v2), as in the official SDK.',
    },
    corpoGrande: 'The body is over 100 MB, the cap of the native pass-through. To dub a large file, send its address in source_url.',
    desligado: (chave) => `The key "${chave}" does not have the native ElevenLabs API on. Turn it on in API keys → Security ("Generate only" or "Everything").`,
    soGeracao: (chave) => `The key "${chave}" only generates and reads on ElevenLabs. Creating, changing or deleting (voices, dubbing, agents) needs the "Everything" level, in API keys → Security.`,
  },

  credencial: {
    contaRemovida: 'the account no longer exists',
    chaveMestra: 'the credential does not open with the vault’s current master key',
    naoLeu: (erro) => `could not read the credential: ${erro}`,
  },
} satisfies TextosDoProxy;
