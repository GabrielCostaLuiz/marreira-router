import type { TextosDasEstatisticas } from '../pt/estatisticas';

export const estatisticas = {
  periodoRotulo: 'Period',
  periodos: {
    '1h': { rotulo: '1 h', nome: 'in the last hour' },
    '24h': { rotulo: '24 h', nome: 'in the last 24 hours' },
    '7d': { rotulo: '7 days', nome: 'in the last 7 days' },
    '30d': { rotulo: '30 days', nome: 'in the last 30 days' },
    '90d': { rotulo: '90 days', nome: 'in the last 90 days' },
    tudo: { rotulo: 'All', nome: 'over all time' },
  },

  indicadores: (periodo) => `Indicators ${periodo}`,

  plural: {
    pedido: ['request', 'requests'],
    falhaAbsorvida: ['failure absorbed', 'failures absorbed'],
    desvio: ['fallback', 'fallbacks'],
    tentativaComFalha: ['failed attempt', 'failed attempts'],
  },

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
    primeiroTokenMedio: (ms) => `first token in ${ms} (average)`,
    tokens: 'Tokens',
    semUso: 'no usage reported',
    doCache: (pct) => `${pct} of the input came from the prompt cache`,
    custo: 'Variable cost',
    seFosseApi: (valor) => `${valor} if it all went through the API`,
    taxaDeFalha: 'Failure rate',
    semTentativas: 'no attempts in this period',
    falhasEDesvios: (falhas, desvios) => `${falhas} · ${desvios}`,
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

  tabela: {
    colunas: { conta: 'Account', modelo: 'Model', rota: 'Route', pedidos: 'Requests', sucesso: 'Success', falhas: 'Failures', tokens: 'Tokens', custo: 'Cost', p95: 'p95' },
    falhasDica: 'Attempts that failed on this row, whether or not the request ended well on another account.',
    vazio: { titulo: 'Nothing in this period', texto: 'When there are requests in the chosen period, the numbers show up here.' },
  },

  exatoDesde: (data) => `Success rate and latency count from ${data}: the detailed log had already been deleted before that, so only requests, tokens and cost remain.`,
  semDetalhe: 'The detailed log had already been deleted for this period: only requests, tokens and cost remain, and there is no success rate or latency.',
  p95Aproximado: 'Approximate p95: over long periods latency is grouped into bands.',
} satisfies TextosDasEstatisticas;
