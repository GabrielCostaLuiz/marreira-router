import type { TextosDoEndpoint } from '../pt/endpoint';

export const endpoint = {
  endereco: {
    titulo: 'API address',
    texto: 'The same for every format; the path tells which one it is. Every /v1 and /v1beta route requires a key.',
    atendendo: 'Serving',
    copiar: 'Copy address',
    metodo: 'Method',
    rota: 'Route',
    formato: 'Format',
    chave: 'The key goes in `Authorization: Bearer mr_live_…` or `x-api-key`. A request without `stream` gets JSON back. To point a coding tool here without touching its configuration, use',
  },

  trafego: {
    titulo: 'Traffic by route',
    texto: (periodo) => `What each API route received ${periodo}.`,
  },

  seletor: {
    titulo: 'Choosing accounts in the request',
    texto: 'Only on keys with "let the client choose accounts"; on the others, the request is refused (403).',
  },

  cabecalhos: {
    titulo: 'X-MR headers',
    texto: 'They are never sent on to the provider.',
    cabecalho: 'Header',
    sentido: 'Direction',
    oQueFaz: 'What it does',
  },

  simulador: {
    titulo: 'Want to see where a request would go?',
    antes: 'The',
    link: 'Route simulator',
    depois: 'shows the plan without calling a provider, the same one the X-MR-Dry-Run header returns.',
  },
} satisfies TextosDoEndpoint;
