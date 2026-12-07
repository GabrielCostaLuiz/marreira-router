import type { TextosDoUpstream } from '../pt/upstream';

export const upstream = {
  semChave: 'the account has no API key',
  semRespostaEm: (s) => `no response in ${s} s`,
  falhaDeRede: 'network failure',
  erroDoProvedor: 'provider error',
  respondeu: (status) => `the provider responded ${status}`,

  servico: { embeddings: 'embeddings', imagem: 'image generation', fala: 'speech (TTS)', transcricao: 'transcription (STT)', busca: 'web search', video: 'video generation' },

  cota: {
    naoInformou: 'the provider did not report the quota',
    semRespostaEm: (s) => `the provider did not answer the quota reading in ${s} s`,
  },

  lista: {
    semAutenticacao: (erro) => `could not build the authentication: ${erro}`,
    redirecionou: 'the provider redirected the list to another address',
    naoEJson: 'the response is not a JSON list',
  },

  elevenlabs: {
    respondeu: (status) => `ElevenLabs responded ${status}`,
    foraDaApi: 'the path leaves the ElevenLabs API',
    redirecionou: (status) => `ElevenLabs redirected (${status}) and the pass-through does not follow redirects`,
    semIdDaCriada: 'ElevenLabs did not return the id of the created voice',
    semIdDaClonada: 'ElevenLabs did not return the id of the cloned voice',
  },

  avisos: {
    risco: 'Uses a subscription session outside the official app. The provider may restrict or ban the account: use it at your own risk, and never for resale. To lower the risk, cap the concurrent requests of the account (Edit account) and, when the provider sells an API key, prefer that.',
    descontinuado: 'Marked as discontinued by the 9router engine.',
  },

  pendencias: {
    dispositivoLocal: 'Connecting to the local device is not in this panel yet.',
    camposProprios: 'Needs its own fields (region, project or cloud credential); coming in a future version.',
    cookie: 'Cookie sessions are not in this panel yet.',
    fluxoProprio: 'This account signs in through its own flow, which is not in this panel yet. For now, it comes in through the 9router import.',
  },
} satisfies TextosDoUpstream;
