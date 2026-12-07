// O que as estatísticas por período dizem em qualquer tela que as mostre: Visão geral, provedor, tela Endpoint e chave
// (`src/server/painel/estatisticas.ts`). O texto que só existe numa dessas telas mora no dicionário dela.

export const estatisticas = {
  /** Nome do grupo de botões de período (leitor de tela). */
  periodoRotulo: 'Período',
  /** `rotulo` no botão e na leitura ("Requisições · 24 h"); `nome` na frase ("nas últimas 24 horas"). */
  periodos: {
    '1h': { rotulo: '1 h', nome: 'na última hora' },
    '24h': { rotulo: '24 h', nome: 'nas últimas 24 horas' },
    '7d': { rotulo: '7 dias', nome: 'nos últimos 7 dias' },
    '30d': { rotulo: '30 dias', nome: 'nos últimos 30 dias' },
    '90d': { rotulo: '90 dias', nome: 'nos últimos 90 dias' },
    tudo: { rotulo: 'Tudo', nome: 'em todo o período' },
  },
  /** `data` já vem escrita ("12/11"). */
  exatoDesde: (data: string) => `Sucesso e latência contam desde ${data}: antes disso o registro detalhado já tinha sido apagado, e só ficaram pedidos, tokens e custo.`,
  /** O período todo é de dias sem registro detalhado (só pedidos, tokens e custo ficaram). */
  semDetalhe: 'Neste período o registro detalhado já tinha sido apagado: só pedidos, tokens e custo ficaram, e sucesso e latência não existem.',
  /** Marca do p95 dos períodos longos (agrupado em faixas de latência, não medido pedido a pedido). */
  p95Aproximado: 'p95 aproximado: nos períodos longos a latência fica agrupada em faixas.',
};

export type TextosDasEstatisticas = typeof estatisticas;
