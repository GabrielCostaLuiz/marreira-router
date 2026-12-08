// O que as estatísticas por período dizem em qualquer tela que as mostre: Visão geral, provedor, tela Endpoint e chave
// (`src/server/painel/estatisticas.ts`, `src/components/estatisticas.tsx`). O texto que só existe numa dessas telas mora no
// dicionário dela.
import type { Par } from './comum';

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

  /** `periodo` é o `nome` do período: "Indicadores nas últimas 24 horas". */
  indicadores: (periodo: string) => `Indicadores ${periodo}`,

  plural: {
    pedido: ['pedido', 'pedidos'] as Par,
    falhaAbsorvida: ['falha absorvida', 'falhas absorvidas'] as Par,
    desvio: ['desvio', 'desvios'] as Par,
    tentativaComFalha: ['tentativa com falha', 'tentativas com falha'] as Par,
  },

  leituras: {
    requisicoes: 'Requisições',
    semAnterior: 'sem período anterior para comparar',
    contraOAnterior: 'vs. o período anterior',
    sucesso: 'Entregues com sucesso',
    /** `falhas` já vem contado ("3 falhas absorvidas"). */
    falhasAbsorvidas: (falhas: string) => `${falhas} por desvio`,
    /** `n` já vem formatado. */
    bloqueadas: (quantas: number, n: string) => `${n} ${quantas === 1 ? 'bloqueada' : 'bloqueadas'} pela política`,
    latencia: 'Latência p95',
    semPrimeiroToken: 'sem primeiro token medido',
    primeiroToken: (ms: string) => `primeiro token em ${ms} (mediana)`,
    primeiroTokenMedio: (ms: string) => `primeiro token em ${ms} (média)`,
    tokens: 'Tokens',
    semUso: 'sem uso relatado',
    doCache: (pct: string) => `${pct} da entrada veio do cache de prompt`,
    custo: 'Custo variável',
    seFosseApi: (valor: string) => `${valor} se fosse tudo por API`,
    /** Falha de tentativa ÷ (falhas + pedidos servidos): quanto do que o provedor recebeu deu errado. */
    taxaDeFalha: 'Taxa de falha',
    semTentativas: 'nenhuma tentativa no período',
    /** `falhas` e `desvios` já vêm contados ("12 tentativas com falha", "9 desvios"). */
    falhasEDesvios: (falhas: string, desvios: string) => `${falhas} · ${desvios}`,
  },

  /** O texto da faísca de cada leitura (descrição do gráfico e o que cada intervalo diz ao passar o mouse). */
  faisca: {
    requisicoes: (periodo: string) => `Requisições por intervalo ${periodo}`,
    sucesso: 'Taxa de sucesso por intervalo',
    p95: 'Latência p95 por intervalo',
    tokens: 'Tokens por intervalo',
    custo: 'Custo variável por intervalo',
    intervaloRequisicoes: (n: string) => `${n} req`,
    intervaloSucesso: (pct: string) => `${pct}% com sucesso`,
    intervaloP95: (ms: string) => `p95 ${ms}`,
    intervaloSemRequisicoes: 'sem requisições',
    intervaloTokens: (n: string) => `${n} tokens`,
  },

  /** As tabelas de detalhe (por conta, por modelo, por rota). */
  tabela: {
    colunas: { conta: 'Conta', modelo: 'Modelo', rota: 'Rota', pedidos: 'Requisições', sucesso: 'Sucesso', falhas: 'Falhas', tokens: 'Tokens', custo: 'Custo', p95: 'p95' },
    /** Dica da coluna Falhas: o que ela conta. */
    falhasDica: 'Tentativas que falharam nesta linha, tenha o pedido terminado bem em outra conta ou não.',
    vazio: { titulo: 'Nada neste período', texto: 'Quando houver requisições no período escolhido, os números aparecem aqui.' },
  },

  /** `data` já vem escrita ("12/11"). */
  exatoDesde: (data: string) => `Sucesso e latência contam desde ${data}: antes disso o registro detalhado já tinha sido apagado, e só ficaram pedidos, tokens e custo.`,
  /** O período todo é de dias sem registro detalhado (só pedidos, tokens e custo ficaram). */
  semDetalhe: 'Neste período o registro detalhado já tinha sido apagado: só pedidos, tokens e custo ficaram, e sucesso e latência não existem.',
  /** Marca do p95 dos períodos longos (agrupado em faixas de latência, não medido pedido a pedido). */
  p95Aproximado: 'p95 aproximado: nos períodos longos a latência fica agrupada em faixas.',
};

export type TextosDasEstatisticas = typeof estatisticas;
