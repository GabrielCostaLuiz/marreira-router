import type { TextosDoInicio } from '../pt/inicio';

export const inicio = {
  saudacao: {
    manha: (nome) => `Good morning, ${nome}.`,
    tarde: (nome) => `Good afternoon, ${nome}.`,
    noite: (nome) => `Good evening, ${nome}.`,
  },

  plural: {
    coisaPede: ['thing needs', 'things need'],
  },

  descricao: {
    atendeu: (pedidos, periodo, sucesso) => `The router served ${pedidos} ${periodo}${sucesso === null ? '' : `, ${sucesso}% successful`}.`,
    pedem: (coisas) => `${coisas} your attention now.`,
    nada: 'Nothing needs your attention now.',
  },

  leituras: {
    contas: 'Connected accounts',
    ativas: (n) => `${n} active`,
    emEspera: (n) => `${n} cooling down`,
    comErro: (n) => `${n} failing`,
  },

  atencao: {
    titulo: 'What needs you now',
    comItens: 'Fix it from here; the router has already worked around the rest on its own.',
    semItens: 'No account failing, cooling down or close to its limit.',
    vazio: { titulo: 'All in order', texto: 'When something needs you, it shows up here.' },
  },

  atalhos: {
    titulo: 'Shortcuts',
    conectar: { titulo: 'Connect an account', texto: 'Subscription login, API key or local server' },
    chave: { titulo: 'Create a key', texto: 'Pick which accounts it uses' },
    combo: { titulo: 'Build a combo', texto: 'Order of models and accounts' },
    rota: { titulo: 'Test a route', texto: 'See where the request would go' },
  },

  mapa: {
    titulo: 'Where the traffic is going',
    texto: 'Colored line: used in the last 24 hours. Hover an item to see only its route; click to open it.',
    legenda: 'Legend',
    rodape: 'Each account shows up as `provider@alias`, the same name a key uses to pick accounts: `cc/claude-opus-5-5@main`.',
  },

  cotas: {
    titulo: 'Quotas running out first',
    texto: 'Accounts with the most usage in the current window.',
    todas: 'All',
    vazio: 'No account with a per-window quota read yet.',
  },

  poupou: {
    titulo: 'How much the router saved',
    texto: (periodo) => `At each model’s reference price, ${periodo}.`,
    seFosseApi: 'If it all went through the API',
    custoReal: 'Actual variable cost',
    fontes: { assinatura: 'Subscriptions instead of API', gratis: 'Free accounts', local: 'Local models' },
    sobra: (valor) => `${valor} that never left your pocket.`,
    compressor: 'Compressor',
    compressorPoupou: (tokens, usd) => `${tokens} fewer input tokens${usd ? ` (${usd})` : ''}`,
    compressorPouparia: (tokens, usd) => `observing: ${tokens} tokens would be saved${usd ? ` (${usd})` : ''}`,
    cache: 'Prompt cache',
    cacheLido: (lido, gravado) => `${lido} of the input read from cache, ${gravado} written`,
    nota: 'Subscription, free account and local model count as zero variable cost; the value is what the same call would cost through the API.',
  },

  pedidos: {
    titulo: 'Latest requests',
    texto: 'With the route each one took.',
    verTodos: 'See all',
    colunas: { hora: 'Time', cliente: 'Client', rota: 'Request → route', status: 'Status', latencia: 'Latency' },
    abrir: (id) => `Open request ${id}`,
    bloqueada: 'blocked',
    falhou: 'failed',
    vazio: { titulo: 'No requests yet', texto: 'Point a client at /v1 with a key; the requests show up here.' },
  },
} satisfies TextosDoInicio;
