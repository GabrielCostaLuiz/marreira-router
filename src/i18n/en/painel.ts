import type { TextosDoPainel } from '../pt/painel';

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const painel = {
  sumiu: { conta: 'removed account', chave: 'removed key', pool: 'removed pool' },
  semChave: 'no key',
  clienteDesconhecido: 'unknown',
  provedorInteiro: (nome) => `${nome} (all accounts)`,
  chaveRevogada: (nome) => `${nome} (revoked)`,
  sim: 'yes',
  nao: 'no',

  atencao: {
    verConta: 'View account',
    verChave: 'View key',
    foraDaRota: (conta) => `${conta} is out of rotation`,
    foraDaRotaTexto: 'The account failed and left the rotation.',
    emEspera: (conta) => `${conta} in cooldown`,
    emEsperaTexto: (volta) => `${volta ? `Comes back by itself ${volta}` : 'Comes back by itself'}; traffic has already moved to the other accounts.`,
    modelosEmEspera: (conta, modelo, n) => `${conta}: ${n === 1 ? `${modelo} in cooldown` : `${n} models in cooldown`}`,
    modelosEmEsperaTexto: (modelo, volta) => `${modelo} comes back by itself ${volta}; the account’s other models keep serving.`,
    circuitoAberto: (conta) => `${conta} with its circuit open`,
    circuitoAbertoTexto: 'It failed several times in a row; the router tries again by itself after the cooldown.',
    cota: (conta, pct) => `${conta} at ${pct} of its quota`,
    cotaTexto: (janela, renova) => `${janela}${renova ? `, renews ${renova}` : ''}. The quota-aware strategy is sparing this account.`,
    token: (conta, quando) => `Token of ${conta} expires ${quando}`,
    tokenTexto: 'The router renews it by itself before it expires: in the background if the account served here in the last week; otherwise, on the next request that uses it.',
    orcamento: (chave, pct) => `Key “${chave}” used ${pct} of its budget`,
    orcamentoTexto: (gasto, teto) => `${gasto} of ${teto} this month.`,
    aoAtingirRebaixa: 'When reached: downgrades to zero-cost routes.',
    aoAtingirBloqueia: 'When reached: blocks (402).',
  },

  exemplos: {
    combo: (id) => `Combo ${id}`,
    conta: 'Specific account',
    automatico: 'Automatic (no prefix)',
    contextoGigante: 'Huge context',
    comImagem: 'With an image',
    comSchema: 'With a JSON schema',
    modeloInexistente: 'A model that does not exist',
    modeloInexistenteId: 'model-that-does-not-exist',
    agenteComSchema: 'my-app/1.0',
    chaveRevogada: 'Revoked key',
  },

  conversa: {
    respondeu: (status) => `The router responded ${status}.`,
  },

  testes: {
    semCotaPorApi: 'The provider does not report the quota through its API.',
    cotaNaoLida: (motivo) => `Could not read the quota: ${motivo}`,
    semVozParaTestar: (motivo) => `the test uses the account’s first voice, and ${motivo}. Through the API, with the voice id in voice, speech depends only on the speech permission`,
    nenhumaVoz: 'the account has no voices: add a voice on ElevenLabs to test speech',
    gerou: (frase, voz) => `generated “${frase}” with the voice ${voz}`,
  },

  envio: {
    recusado: 'Request refused',
    soOPainel: 'This route only serves the panel itself.',
    outraOrigem: 'The origin is not the panel.',
    audiosGrandes: 'Audio files too large',
    audiosGrandesTexto: 'The audio files are over 50 MB in total. Send fewer or shorter samples.',
    conversaAnexosGrandes: 'Attachments too large',
    conversaAnexosGrandesTexto: 'The conversation attachments total more than 8 MiB.',
  },

  importacao: {
    prefixoOcupado: (prefixo) => `The prefix ${prefixo}/ already belongs to another provider here.`,
    provedorDesconhecido: (provedor) => `The engine does not know the provider “${provedor}”.`,
    contaJaExiste: (prefixo, identificacao) => `There is already a ${prefixo}/ account with ${identificacao}.`,
    ignorado: {
      semConta: (provedor) => `no ${provedor} account here`,
      provedor: 'unknown provider',
      naoServe: (provedor) => `${provedor} does not serve this model here`,
      estagiosDemais: (max) => `a combo here goes up to ${max} stages`,
    },
    estrategia: (nome) => `The combo strategy “${nome}” does not exist here: the models become stages in order (the next one takes over when the previous one fails).`,
    mesmoToken:
      'Subscription (OAuth) accounts come with the SAME refresh token as 9router. If both renew the token, the provider may drop the session (Codex changes the refresh token on every renewal). After importing, turn those accounts off in the source 9router or sign in again here.',
    chavesAntigas: (n) => (n === 1 ? 'The old API key does not come along (it has no scope): the import can create a new one.' : `The ${n} old API keys do not come along (they have no scope): the import can create a new one.`),
    historico: (registros) => `The usage history (${qtd(registros, 'record', 'records')}) stays in 9router.`,
    compativeis: (n) => `${qtd(n, 'own compatible provider', 'own compatible providers')}: create in Providers with the same address.`,
    modelosProprios: (provedor, n) => `Own models of ${provedor} (${n}): the file has no account from that provider.`,
    semEquivalente: (ajuste) => `No direct equivalent: ${ajuste}.`,
    ajustes: {
      raciocinio: 'reasoning forced per provider (adjust it on each provider here)',
      visao: 'vision adapter (here a candidate without vision drops out of a request with an image by itself)',
    },
    descricaoDoCombo: (nome) => `Imported from 9router (“${nome}”).`,
    nomeDaChave: 'Imported from 9router',
    comboFalhou: (combo, motivo) => `Combo ${combo}: ${motivo}`,
  },
} satisfies TextosDoPainel;
