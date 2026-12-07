// O que os adaptadores de provedor (`src/upstream/`) escrevem quando a falha é nossa de contar (sem chave, sem resposta,
// redirecionamento) e o que o catálogo diz de um provedor. A mensagem do próprio provedor passa como veio.
export const upstream = {
  semChave: 'a conta não tem chave de API',
  semRespostaEm: (s: number) => `sem resposta em ${s} s`,
  falhaDeRede: 'falha de rede',
  erroDoProvedor: 'erro do provedor',
  respondeu: (status: number) => `o provedor respondeu ${status}`,

  /** Como o serviço de mídia aparece no rastro ("GLM não faz embeddings"). */
  servico: { embeddings: 'embeddings', imagem: 'geração de imagem', fala: 'fala (TTS)', transcricao: 'transcrição (STT)', busca: 'busca na web', video: 'geração de vídeo' },

  cota: {
    naoInformou: 'o provedor não informou a cota',
    semRespostaEm: (s: number) => `o provedor não respondeu a leitura de cota em ${s} s`,
  },

  lista: {
    semAutenticacao: (erro: string) => `não deu para montar a autenticação: ${erro}`,
    redirecionou: 'o provedor redirecionou a lista para outro endereço',
    naoEJson: 'a resposta não é uma lista em JSON',
  },

  elevenlabs: {
    respondeu: (status: number) => `o ElevenLabs respondeu ${status}`,
    foraDaApi: 'o caminho sai da API do ElevenLabs',
    redirecionou: (status: number) => `o ElevenLabs redirecionou (${status}) e a passagem não segue redirecionamento`,
    semIdDaCriada: 'o ElevenLabs não devolveu o id da voz criada',
    semIdDaClonada: 'o ElevenLabs não devolveu o id da voz clonada',
  },

  /** Aviso do catálogo sobre um provedor. */
  avisos: {
    risco: 'Usa a sessão de uma assinatura fora do app oficial. O provedor pode restringir ou banir a conta: use por sua conta e risco, e nunca para revenda. Para reduzir o risco, limite os pedidos simultâneos da conta (Editar conta) e, quando o provedor vende chave de API, prefira ela.',
    descontinuado: 'Marcado como descontinuado pelo motor do 9router.',
  },

  /** Por que uma conta ainda não conecta por este painel. */
  pendencias: {
    dispositivoLocal: 'Conexão com o dispositivo local ainda não está neste painel.',
    camposProprios: 'Pede campos próprios (região, projeto ou credencial de nuvem); chega numa próxima versão.',
    cookie: 'Sessão por cookie ainda não está neste painel.',
    fluxoProprio: 'O login desta conta usa um fluxo próprio que ainda não está neste painel. Por enquanto, entra pela importação do 9router.',
  },
};

export type TextosDoUpstream = typeof upstream;
