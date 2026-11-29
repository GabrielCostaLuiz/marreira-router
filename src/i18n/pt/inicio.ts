// Tela de Início, a Visão geral (`src/app/(painel)/(inicio)/`): a saudação, as seis leituras do período, "o que pede
// você agora", os atalhos, o cartão do mapa de rotas, as cotas, a economia e os últimos pedidos. O cabeçalho fixo não
// existe aqui (a saudação depende de quem entra e da hora); o nome de cada estado de conta mora em `rotulos.ts`. O que
// o servidor escreve (os avisos de "o que pede você agora", `src/server/painel/visao-geral.ts`) continua como está.
import type { Par } from './comum';

export const inicio = {
  saudacao: {
    manha: (nome: string) => `Bom dia, ${nome}.`,
    tarde: (nome: string) => `Boa tarde, ${nome}.`,
    noite: (nome: string) => `Boa noite, ${nome}.`,
  },

  periodoRotulo: 'Período',
  /** `rotulo` no botão e na leitura ("Requisições · 24 h"); `nome` na frase ("nas últimas 24 horas"). */
  periodos: {
    '1h': { rotulo: '1 h', nome: 'na última hora' },
    '24h': { rotulo: '24 h', nome: 'nas últimas 24 horas' },
    '7d': { rotulo: '7 dias', nome: 'nos últimos 7 dias' },
  },

  plural: {
    pedido: ['pedido', 'pedidos'] as Par,
    coisaPede: ['coisa pede', 'coisas pedem'] as Par,
    falhaAbsorvida: ['falha absorvida', 'falhas absorvidas'] as Par,
    desvio: ['desvio', 'desvios'] as Par,
  },

  descricao: {
    /** `pedidos` já vem contado ("12 pedidos"), `periodo` é o `nome` do período e `sucesso` já vem formatado, sem o `%`. */
    atendeu: (pedidos: string, periodo: string, sucesso: string | null) => `O roteador atendeu ${pedidos} ${periodo}${sucesso === null ? '' : `, ${sucesso}% com sucesso`}.`,
    /** `coisas` já vem contado ("2 coisas pedem"). */
    pedem: (coisas: string) => `${coisas} você agora.`,
    nada: 'Nada pede você agora.',
  },

  /** `periodo` é o `nome` do período: "Indicadores nas últimas 24 horas". */
  indicadores: (periodo: string) => `Indicadores ${periodo}`,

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
    tokens: 'Tokens',
    semUso: 'sem uso relatado',
    doCache: (pct: string) => `${pct} da entrada veio do cache de prompt`,
    custo: 'Custo variável',
    seFosseApi: (valor: string) => `${valor} se fosse tudo por API`,
    contas: 'Contas conectadas',
    ativas: (n: number) => `${n} ativas`,
    emEspera: (n: number) => `${n} em espera`,
    comErro: (n: number) => `${n} com erro`,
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

  atencao: {
    titulo: 'O que pede você agora',
    comItens: 'Resolva daqui mesmo; o resto o roteador já contornou sozinho.',
    semItens: 'Nenhuma conta com erro, em espera ou perto do limite.',
    vazio: { titulo: 'Tudo em ordem', texto: 'Quando algo precisar de você, aparece aqui.' },
  },

  atalhos: {
    titulo: 'Atalhos',
    conectar: { titulo: 'Conectar uma conta', texto: 'Login da assinatura, chave de API ou servidor local' },
    chave: { titulo: 'Criar uma chave', texto: 'Escolha quais contas ela usa' },
    combo: { titulo: 'Montar um combo', texto: 'Ordem de modelos e contas' },
    rota: { titulo: 'Testar uma rota', texto: 'Veja por onde o pedido iria' },
  },

  mapa: {
    titulo: 'Por onde o tráfego está indo',
    texto: 'Linha colorida: usada nas últimas 24 horas. Passe o mouse num item para ver só a rota dele; clique para abrir.',
    legenda: 'Legenda',
    /** Com `código` marcado por crases (`rico`). */
    rodape: 'Cada conta aparece como `provedor@apelido`, o mesmo nome que uma chave usa para escolher contas: `cc/claude-opus-5-5@principal`.',
  },

  cotas: {
    titulo: 'Cotas que acabam primeiro',
    texto: 'Contas com mais uso na janela atual.',
    todas: 'Todas',
    vazio: 'Nenhuma conta com cota por janela lida ainda.',
  },

  poupou: {
    titulo: 'Quanto o roteador poupou',
    /** `periodo` é o `nome` do período. */
    texto: (periodo: string) => `Pelo preço de referência de cada modelo, ${periodo}.`,
    seFosseApi: 'Se fosse tudo por API',
    custoReal: 'Custo variável real',
    fontes: { assinatura: 'Assinaturas no lugar de API', gratis: 'Contas grátis', local: 'Modelos locais' },
    sobra: (valor: string) => `${valor} que não saíram do bolso.`,
    /** O compressor: só aparece quando houve o que medir no período. */
    compressor: 'Compressor',
    compressorPoupou: (tokens: string, usd: string | null) => `${tokens} tokens de entrada a menos${usd ? ` (${usd})` : ''}`,
    compressorPouparia: (tokens: string, usd: string | null) => `em observação: ${tokens} tokens sairiam${usd ? ` (${usd})` : ''}`,
    cache: 'Cache de prompt',
    cacheLido: (lido: string, gravado: string) => `${lido} da entrada lida do cache, ${gravado} gravada`,
    nota: 'Assinatura, conta grátis e modelo local contam como custo variável zero; o valor é o que custaria a mesma chamada por API.',
  },

  pedidos: {
    titulo: 'Últimos pedidos',
    texto: 'Com a rota que cada um tomou.',
    verTodos: 'Ver todos',
    colunas: { hora: 'Hora', cliente: 'Cliente', rota: 'Pedido → rota', status: 'Status', latencia: 'Latência' },
    abrir: (id: string) => `Abrir a requisição ${id}`,
    bloqueada: 'bloqueada',
    falhou: 'falhou',
    vazio: { titulo: 'Nenhum pedido ainda', texto: 'Aponte um cliente para o /v1 com uma chave; os pedidos aparecem aqui.' },
  },
};

export type TextosDoInicio = typeof inicio;
