import type { TextosDasRequisicoes } from '../pt/requisicoes';

export const requisicoes = {
  exportarCsv: 'Export CSV',

  filtros: {
    buscar: 'Search requests',
    placeholder: 'ID, client, model or account (e.g. cc@principal)',
    rotuloDoStatus: 'Status',
    status: { todas: 'All', sucesso: 'Success', desvio: 'With fallback', bloqueadas: 'Blocked', falharam: 'Failed' },
    chave: 'Key',
    todasAsChaves: 'All keys',
    revogada: (nome) => `${nome} (revoked)`,
    provedor: 'Provider',
    todosOsProvedores: 'All providers',
    aoVivo: 'Live',
  },

  colunas: {
    hora: 'Time',
    cliente: 'Client',
    pedido: 'Requested',
    rotaFinal: 'Final route',
    tentativas: 'Attempts',
    tokens: 'Tokens',
    custo: 'Cost',
    latencia: 'Latency',
    status: 'Status',
  },

  lista: {
    abrir: (id) => `Open request ${id}`,
    semUso: 'The provider did not report usage',
    cache: (percentual) => `${percentual} cached`,
    assinatura: 'subscription',
  },

  vazio: {
    comFiltro: { titulo: 'No requests match these filters', texto: 'Clear the search or pick another status.' },
    semFiltro: { titulo: 'No requests yet', texto: 'As soon as a client calls /v1 with a key, the calls show up here.' },
    limpar: 'Clear filters',
  },

  rodape: {
    mostrando: (quantas, total) => `Showing ${quantas} of ${total}`,
    retencao: (dias) => `metadata retention: ${dias} ${dias === 1 ? 'day' : 'days'}`,
    estimado: '* usage estimated (the provider did not report it)',
  },

  gaveta: {
    titulo: 'Request',
    clienteDesconhecido: 'unknown client',
    chave: 'Key',
    semChave: 'no valid key',
    endpoint: 'Endpoint',
    streaming: 'streaming',
    modeloPedido: 'Requested model',
    seletor: 'selector',
    semUso: 'the provider did not report it',
    tokens: (entrada, saida, cache, gravado) => {
      const doCache = [cache && `${cache} cached`, gravado && `${gravado} written to the cache`].filter(Boolean).join(', ');
      return `${entrada} input${doCache ? ` (${doCache})` : ''} · ${saida} output`;
    },
    estimado: 'estimated',
    semCusto: 'No per-use cost (subscription, free or local)',
    compressao: 'Compression',
    comprimiu: (perfil, antes, depois, pct) => `${perfil} profile: ${antes} → ${depois} characters (${pct} less)`,
    observou: (perfil, antes, depois, pct) => `Observing, ${perfil.toLowerCase()} profile: ${antes} → ${depois} characters (${pct} less). The request went out as it came.`,
    nadaAEncolher: (perfil) => `${perfil} profile: nothing to shrink in this request`,
    economizou: (tokens, usd) => `≈ ${tokens} fewer input tokens${usd ? ` (${usd})` : ''}`,
    economizaria: (tokens, usd) => `≈ ${tokens} input tokens would be saved${usd ? ` (${usd})` : ''}`,
    concisa: (nivel) => `${nivel.toLowerCase()} concise reply`,
    equivalente: (valor) => `API equivalent: ${valor}`,
    tempo: 'Time',
    noTotal: (tempo) => `${tempo} total`,
    primeiroToken: (tempo) => `first token in ${tempo}`,
    tabela: { estagio: 'Stage', conta: 'Account', resultado: 'Result' },
    resultado: { ok: 'Served', failed: 'Failed', skipped: 'Skipped' },
    rastro: 'Decision trace',
    cabecalhosDevolvidos: 'Headers returned to the client',
    resposta: 'Response',
    semConteudo: {
      titulo: 'The conversation content was not stored.',
      texto: 'The router only records metadata: who asked, the route taken, usage and timing.',
    },
    copiarId: 'Copy ID',
    idCopiado: 'Request ID copied',
  },

  csv: {
    naoEncontrado: 'Not found',
    colunas: {
      id: 'id',
      quando: 'timestamp',
      cliente: 'client',
      chave: 'key',
      pedido: 'requested_model',
      conta: 'account',
      modelo_servido: 'served_model',
      status: 'status',
      tentativas: 'attempts',
      tokens_entrada: 'input_tokens',
      tokens_saida: 'output_tokens',
      tokens_cache: 'cached_tokens',
      uso_estimado: 'usage_estimated',
      custo_usd: 'cost_usd',
      latencia_ms: 'latency_ms',
      bloqueio: 'block_reason',
      tokens_escrita_cache: 'cache_write_tokens',
      compressao: 'compression',
      tokens_economizados: 'saved_tokens',
      economizado_usd: 'saved_usd',
    },
  },
} satisfies TextosDasRequisicoes;
