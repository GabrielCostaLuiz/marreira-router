import type { TextosDaRegra } from '../pt/regras-texto';

export const regrasTexto = {
  campos: {
    client: 'Client (User-Agent)',
    model: 'Requested model',
    endpoint: 'Format (endpoint)',
    input_tokens: 'Input tokens',
    has_images: 'Has an image',
    has_audio: 'Has audio',
    has_video: 'Has video',
    has_file: 'Has a file',
    time: 'Time of day',
    key: 'Key',
    key_budget: 'Monthly budget used',
  },

  operadores: {
    contains: 'contains',
    matches: 'matches (wildcard *)',
    eq: 'is',
    gt: 'greater than',
    lt: 'less than',
    is: 'is',
    between: 'between',
    in: 'is one of',
  },

  acoes: { route: 'Change the route to', filter: 'Require from candidates', prefer: 'Prefer the accounts' },

  capacidades: { tools: 'tools', vision: 'vision', reasoning: 'reasoning' },
  dias: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],

  sim: 'yes',
  nao: 'no',
  chaveRemovida: 'removed key',
  contextoDoPedido: 'context that fits the request',
  contextoMinimo: (tokens) => `context ≥ ${tokens}`,
  juntar: (partes) => partes.join(' and '),
  nada: 'nothing',
} satisfies TextosDaRegra;
