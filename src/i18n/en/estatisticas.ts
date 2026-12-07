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
  exatoDesde: (data) => `Success rate and latency count from ${data}: the detailed log had already been deleted before that, so only requests, tokens and cost remain.`,
  semDetalhe: 'The detailed log had already been deleted for this period: only requests, tokens and cost remain, and there is no success rate or latency.',
  p95Aproximado: 'Approximate p95: over long periods latency is grouped into bands.',
} satisfies TextosDasEstatisticas;
