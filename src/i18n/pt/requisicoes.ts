// Tela de Requisições (`src/app/(painel)/requisicoes/`): filtros, a tabela, o rodapé, a gaveta do detalhe e o CSV. O
// cabeçalho da tela mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`. O rastro da decisão (gaveta) vem
// gravado do banco e é texto do motor: não passa por aqui.
import type { FiltroDeStatus } from '@/server/painel/requisicoes';

export const requisicoes = {
  exportarCsv: 'Exportar CSV',

  filtros: {
    buscar: 'Buscar requisição',
    placeholder: 'ID, cliente, modelo ou conta (ex.: cc@principal)',
    rotuloDoStatus: 'Status',
    /** Um botão por filtro de `FILTROS_DE_STATUS` (`src/server/painel/requisicoes.ts`): a chave é o código da URL. */
    status: { todas: 'Todas', sucesso: 'Sucesso', desvio: 'Com desvio', bloqueadas: 'Bloqueadas', falharam: 'Falharam' } satisfies Record<FiltroDeStatus, string>,
    chave: 'Chave',
    todasAsChaves: 'Todas as chaves',
    /** Chave revogada continua na lista (o histórico dela existe): o nome ganha a marca. */
    revogada: (nome: string) => `${nome} (revogada)`,
    provedor: 'Provedor',
    todosOsProvedores: 'Todos os provedores',
    aoVivo: 'Ao vivo',
  },

  colunas: {
    hora: 'Hora',
    cliente: 'Cliente',
    pedido: 'Pedido',
    rotaFinal: 'Rota final',
    tentativas: 'Tentativas',
    tokens: 'Tokens',
    custo: 'Custo',
    latencia: 'Latência',
    status: 'Status',
  },

  lista: {
    abrir: (id: string) => `Abrir a requisição ${id}`,
    semUso: 'O provedor não relatou o uso',
    /** `percentual` já vem formatado: "62%". */
    cache: (percentual: string) => `${percentual} cache`,
    assinatura: 'assinatura',
  },

  vazio: {
    comFiltro: { titulo: 'Nenhuma requisição com esses filtros', texto: 'Limpe a busca ou escolha outro status.' },
    semFiltro: { titulo: 'Nenhuma requisição ainda', texto: 'Assim que um cliente chamar o /v1 com uma chave, as chamadas aparecem aqui.' },
    limpar: 'Limpar filtros',
  },

  rodape: {
    /** Os dois números já vêm formatados. */
    mostrando: (quantas: string, total: string) => `Mostrando ${quantas} de ${total}`,
    retencao: (dias: number) => `retenção de metadados: ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
    estimado: '* uso estimado (o provedor não relatou)',
  },

  gaveta: {
    titulo: 'Requisição',
    clienteDesconhecido: 'cliente desconhecido',
    chave: 'Chave',
    semChave: 'sem chave válida',
    endpoint: 'Endpoint',
    streaming: 'streaming',
    modeloPedido: 'Modelo pedido',
    seletor: 'seletor',
    semUso: 'o provedor não relatou',
    /** Os números já vêm formatados; `cache` (lido) e `gravado` são null quando não houve. */
    tokens: (entrada: string, saida: string, cache: string | null, gravado: string | null) => {
      const doCache = [cache && `${cache} do cache`, gravado && `${gravado} gravados no cache`].filter(Boolean).join(', ');
      return `${entrada} de entrada${doCache ? ` (${doCache})` : ''} · ${saida} de saída`;
    },
    estimado: 'estimado',
    semCusto: 'Sem custo por uso (assinatura, grátis ou local)',
    compressao: 'Compressão',
    /** `pct` já vem formatado: "27,3%". */
    comprimiu: (perfil: string, antes: string, depois: string, pct: string) => `Perfil ${perfil.toLowerCase()}: ${antes} → ${depois} caracteres (${pct} a menos)`,
    observou: (perfil: string, antes: string, depois: string, pct: string) => `Em observação, perfil ${perfil.toLowerCase()}: ${antes} → ${depois} caracteres (${pct} a menos). O pedido seguiu como veio.`,
    nadaAEncolher: (perfil: string) => `Perfil ${perfil.toLowerCase()}: nada a encolher neste pedido`,
    economizou: (tokens: string, usd: string | null) => `≈ ${tokens} tokens de entrada a menos${usd ? ` (${usd})` : ''}`,
    economizaria: (tokens: string, usd: string | null) => `≈ ${tokens} tokens de entrada sairiam${usd ? ` (${usd})` : ''}`,
    concisa: (nivel: string) => `resposta concisa ${nivel.toLowerCase()}`,
    /** `valor` já vem em dinheiro: "US$ 0,0123". */
    equivalente: (valor: string) => `equivalente por API: ${valor}`,
    tempo: 'Tempo',
    /** As durações já vêm formatadas: "1,2 s". */
    noTotal: (tempo: string) => `${tempo} no total`,
    primeiroToken: (tempo: string) => `primeiro token em ${tempo}`,
    tabela: { estagio: 'Estágio', conta: 'Conta', resultado: 'Resultado' },
    resultado: { ok: 'Serviu', failed: 'Falhou', skipped: 'Pulada' },
    rastro: 'Rastro da decisão',
    cabecalhosDevolvidos: 'Cabeçalhos devolvidos ao cliente',
    resposta: 'Resposta',
    semConteudo: {
      titulo: 'O conteúdo da conversa não foi guardado.',
      texto: 'O roteador registra só metadados: quem pediu, a rota, o uso e o tempo.',
    },
    copiarId: 'Copiar ID',
    idCopiado: 'ID da requisição copiado',
  },

  csv: {
    naoEncontrado: 'Não encontrado',
    /** O nome de cada coluna do CSV, por idioma. A chave é o identificador da coluna (o do pt-BR, que é o de hoje). */
    colunas: {
      id: 'id',
      quando: 'quando',
      cliente: 'cliente',
      chave: 'chave',
      pedido: 'pedido',
      conta: 'conta',
      modelo_servido: 'modelo_servido',
      status: 'status',
      tentativas: 'tentativas',
      tokens_entrada: 'tokens_entrada',
      tokens_saida: 'tokens_saida',
      tokens_cache: 'tokens_cache',
      uso_estimado: 'uso_estimado',
      custo_usd: 'custo_usd',
      latencia_ms: 'latencia_ms',
      bloqueio: 'bloqueio',
      tokens_escrita_cache: 'tokens_escrita_cache',
      compressao: 'compressao',
      tokens_economizados: 'tokens_economizados',
      economizado_usd: 'economizado_usd',
    },
  },
};

export type TextosDasRequisicoes = typeof requisicoes;
