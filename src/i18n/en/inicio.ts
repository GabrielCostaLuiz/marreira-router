import type { TextosDoInicio } from '../pt/inicio';

export const inicio = {
  saudacao: {
    manha: (nome) => `Good morning, ${nome}.`,
    tarde: (nome) => `Good afternoon, ${nome}.`,
    noite: (nome) => `Good evening, ${nome}.`,
  },

  periodoRotulo: 'Period',
  periodos: {
    '1h': { rotulo: '1 h', nome: 'in the last hour' },
    '24h': { rotulo: '24 h', nome: 'in the last 24 hours' },
    '7d': { rotulo: '7 days', nome: 'in the last 7 days' },
  },

  plural: {
    pedido: ['request', 'requests'],
    coisaPede: ['thing needs', 'things need'],
    falhaAbsorvida: ['failure absorbed', 'failures absorbed'],
    desvio: ['fallback', 'fallbacks'],
  },

  descricao: {
    atendeu: (pedidos, periodo, sucesso) => `The router served ${pedidos} ${periodo}${sucesso === null ? '' : `, ${sucesso}% successful`}.`,
    pedem: (coisas) => `${coisas} your attention now.`,
    nada: 'Nothing needs your attention now.',
  },

  indicadores: (periodo) => `Indicators ${periodo}`,

  leituras: {
    requisicoes: 'Requests',
    semAnterior: 'no previous period to compare',
    contraOAnterior: 'vs. the previous period',
    sucesso: 'Delivered successfully',
    falhasAbsorvidas: (falhas) => `${falhas} by fallback`,
    bloqueadas: (quantas, n) => `${n} blocked by policy`,
    latencia: 'p95 latency',
    semPrimeiroToken: 'no first token measured',
    primeiroToken: (ms) => `first token in ${ms} (median)`,
    tokens: 'Tokens',
    semUso: 'no usage reported',
    doCache: (pct) => `${pct} of the input came from the prompt cache`,
    custo: 'Variable cost',
    seFosseApi: (valor) => `${valor} if it all went through the API`,
    contas: 'Connected accounts',
    ativas: (n) => `${n} active`,
    emEspera: (n) => `${n} cooling down`,
    comErro: (n) => `${n} failing`,
  },

  faisca: {
    requisicoes: (periodo) => `Requests per interval ${periodo}`,
    sucesso: 'Success rate per interval',
    p95: 'p95 latency per interval',
    tokens: 'Tokens per interval',
    custo: 'Variable cost per interval',
    intervaloRequisicoes: (n) => `${n} req`,
    intervaloSucesso: (pct) => `${pct}% successful`,
    intervaloP95: (ms) => `p95 ${ms}`,
    intervaloSemRequisicoes: 'no requests',
    intervaloTokens: (n) => `${n} tokens`,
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
