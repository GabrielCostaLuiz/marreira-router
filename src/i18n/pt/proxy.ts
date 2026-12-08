// O que o proxy escreve: os passos da execução no rastro e a mensagem dos erros de `/v1`, `/v1beta` e
// `/v1/elevenlabs`. Sai no idioma da instância; o `error.code` é o mesmo nos dois. A mensagem do provedor que volta ao
// cliente passa como veio.
export const proxy = {
  rastro: {
    nativa: 'Passagem nativa',
    desistiu: 'O cliente desistiu',
    desistiuDetalhe: 'A conexão fechou antes da resposta: o pedido ao provedor foi cancelado.',
    respondeuEm: (ms: number) => `Respondeu em ${ms} ms`,
    servidoPor: (conta: string) => `Servido por ${conta}`,
    contaOcupada: 'Conta no teto de pedidos simultâneos: pulada, tenta a próxima.',
    novaTentativa: (conta: string) => `Nova tentativa em ${conta}`,
    novaTentativaDetalhe: (n: number, de: number, erro: string) => `${n}ª de ${de} na mesma conta: erro ${erro} do provedor costuma passar.`,
    avanca: 'Avança de estágio',
    avancaDetalhe: (classe: string, estagio: number) => `Falha de ${classe} e o estágio ${estagio} deixa avançar.`,
    nenhumaServiu: 'Nenhuma tentativa serviu',
  },

  erros: {
    faltaChave: (onde: string) => `Falta a chave de API do Marreira Router (${onde}).`,
    ondeVaiAChave: {
      gemini: 'cabeçalho x-goog-api-key',
      elevenlabs: 'cabeçalho xi-api-key, como o SDK do ElevenLabs manda, ou Authorization: Bearer',
      padrao: 'Authorization: Bearer mr_live_… ou x-api-key',
    },
    chaveInvalida: 'Chave de API inválida.',
    semChaveValida: 'Falta uma chave de API válida do Marreira Router (Authorization: Bearer mr_live_…, x-api-key ou xi-api-key).',
    semChaveValidaGemini: 'Falta uma chave de API válida do Marreira Router (cabeçalho x-goog-api-key).',
    corpoGrande: (mb: number) => `O corpo do pedido passa de ${mb} MB, o teto de um pedido em JSON.`,
    audioGrande: (mb: number) => `O arquivo passa de ${mb} MB, o teto da transcrição.`,
    corpoInvalido: 'O corpo do pedido precisa ser um objeto JSON.',
    transcricaoInvalida: 'A transcrição vem em multipart/form-data: o áudio no campo "file" e o modelo em "model".',
    consultaAusente: 'A busca precisa do texto no campo "query".',
    promptAusente: 'O vídeo precisa da descrição no campo "prompt" e do modelo com o provedor na frente, como openrouter/google/veo-3.1.',
    videoNaoEncontrado: 'Vídeo não encontrado para esta chave.',
    videoSemResposta: (status: number) => `O provedor respondeu ${status} ao consultar o vídeo.`,
    videoNaoGuardado: (jobDoProvedor: string) => `O provedor aceitou o vídeo (${jobDoProvedor}), mas o roteador não conseguiu guardá-lo. Não tente de novo: o vídeo já está sendo gerado e cobrado na conta.`,
    diagnosticoDesligado: (chave: string) => `A chave "${chave}" não tem o diagnóstico ligado (X-MR-Dry-Run e X-MR-Explain). Ligue em Chaves de API → Segurança.`,
    limite: (chave: string, limite: string) => `A chave "${chave}" atingiu o ${limite}.`,
    limites: {
      conc: (max: number) => `limite de ${max} requisições simultâneas da chave`,
      rpm: (max: number) => `limite de ${max} requisições por minuto da chave`,
      tpm: (max: number) => `limite de ${max} tokens por minuto da chave`,
    },
    interno: 'Falha interna do Marreira Router ao atender o pedido.',
    clienteDesistiu: 'O cliente fechou a conexão antes da resposta.',
    nenhumaConta: 'Nenhuma conta disponível.',
    nenhumaAtendeu: (tentativas: number, conta: string, status: string, mensagem: string) =>
      `Nenhuma conta conseguiu atender (${tentativas} ${tentativas === 1 ? 'tentativa' : 'tentativas'}). Última: ${conta} respondeu ${status} · ${mensagem}`,
  },

  gemini: {
    caminho: 'Caminho esperado: /v1beta/models/{modelo}:generateContent, :streamGenerateContent ou :countTokens.',
    metodo: (metodo: string) => `O método ${metodo} não existe aqui: use generateContent, streamGenerateContent ou countTokens.`,
  },

  elevenlabs: {
    /** Cabe em "não faz …" e "Nenhum provedor … faz …". */
    nomeDoServico: 'a API nativa do ElevenLabs',
    caminho: {
      falta: 'Falta o caminho da API do ElevenLabs depois de /v1/elevenlabs (exemplo: /v1/elevenlabs/v1/voices).',
      invalido: 'Caminho inválido para a API do ElevenLabs.',
      versao: 'O caminho começa pela versão da API do ElevenLabs (v1 ou v2), como no SDK oficial.',
    },
    corpoGrande: 'O corpo passa de 100 MB, o teto da passagem nativa. Para dublar arquivo grande, mande o endereço dele em source_url.',
    desligado: (chave: string) => `A chave "${chave}" não tem a API nativa do ElevenLabs ligada. Ligue em Chaves de API → Segurança ("Só gerar" ou "Tudo").`,
    soGeracao: (chave: string) => `A chave "${chave}" só gera e lê no ElevenLabs. Criar, mudar ou apagar (vozes, dublagem, agentes) pede o nível "Tudo", em Chaves de API → Segurança.`,
  },

  /** A credencial da conta não serve para montar o pedido. */
  credencial: {
    contaRemovida: 'a conta não existe mais',
    chaveMestra: 'a credencial não abre com a chave-mestra atual do cofre',
    naoLeu: (erro: string) => `não foi possível ler a credencial: ${erro}`,
  },
};

export type TextosDoProxy = typeof proxy;
