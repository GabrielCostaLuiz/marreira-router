import type { TextosDoBuscador } from '../pt/buscador';

export const buscador = {
  buscar: 'Search models',

  servico: {
    fala: 'speech',
    transcricao: 'transcription',
  },

  origem: {
    'ao-vivo': 'live list',
    catalogo: 'engine catalog',
    ambos: 'live and in the catalog',
    manual: 'added by hand',
  },

  teste: {
    pelaConta: (conta) => `through account ${conta}`,
    respondeu: (tempo) => `Responded in ${tempo}`,
    provedorServiu: (modelo) => `the provider served ${modelo}`,
  },

  testar: {
    botao: 'Test',
    testando: 'Testing…',
    aria: (modelo) => `Test ${modelo}`,
    semConta: 'Connect an account to test',
    fala: (frase, caracteres) => `Generates “${frase}” with one of the account’s voices (${caracteres} characters of credit)`,
    conversa: 'Sends “ping”, asking this model for 1 token',
  },

  conta: {
    testarPela: 'Test through account',
    pausada: 'paused',
    comErro: 'failing',
    emEspera: 'cooling down',
  },

  aoVivo: {
    ok: (modelos, conta) => `Live: ${modelos} through account ${conta}, added to the engine catalog.`,
    falhou: (conta, motivo) => `The live list failed through account ${conta} (${motivo}). Showing the engine catalog.`,
    semLista: 'This provider does not publish its model list: showing the engine catalog.',
    semConta: 'No account connected: engine catalog only, and testing is unavailable.',
    qualquerIdSozinho: 'Accepts any id: type the full id in the search box to test or add it.',
    qualquerIdComFiltro: 'Accepts any id: pick this provider in the filter and type the full id.',
  },

  modal: {
    titulo: {
      provedor: (nome) => `${nome} models`,
      todos: 'Search models across providers',
    },
    texto: 'What the provider lists right now, added to the engine catalog. Testing sends “ping”, asking for 1 token through the chosen account.',
    buscar: 'Search models',
    exemploDeBusca: 'model id or name',
    renovar: 'Ask the provider for the list again',
    provedor: 'Provider',
    todosOsProvedores: 'All providers',
    mostrar: 'Which models to show',
    carregando: 'Asking the providers for the list…',
    falhou: 'Could not search the models',
    recorte: {
      todos: 'All',
      novos: 'Not served',
      servidos: 'Served',
    },
    nenhum: 'No models found',
    nenhumNaLista: 'No models in this list.',
    confiraOIdSemEspaco: 'Check the id: it has no spaces.',
    confiraOId: 'Check the id. For an id that no list has, pick the provider in the filter and type the full id.',
    mostrando: (limite, total) => `Showing ${limite} of ${total}. Type part of the id to narrow it down.`,
    rodapeDeQuemEdita: 'Adding saves right away: the model joins the provider’s served list.',
    rodapeDeQuemLe: 'Adding requires the role of someone who edits routing.',
  },

  linha: {
    idDigitado: 'typed id: test it before adding',
    contexto: (tokens) => `${tokens} of context`,
    removido: 'removed from this provider',
    servido: 'Served',
    acrescentar: 'Add',
    acrescentando: 'Adding…',
    acrescentarAria: (modelo) => `Add ${modelo}`,
    jaServido: (modelo) => `${modelo} was already served.`,
    acrescentado: (modelo) => `${modelo} added: it already applies to the next requests.`,
  },
} satisfies TextosDoBuscador;
