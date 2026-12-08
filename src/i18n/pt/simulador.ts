// Tela do Simulador (`src/app/(painel)/simulador/`): a aba Rota (a requisição de teste, o resultado, as candidatas por
// estágio e a chamada equivalente) e a aba Conversa de teste. O cabeçalho de cada aba mora em `cabecalhos.ts`; os
// botões de sempre, em `comum.ts`. O rastro, os motivos de exclusão e o plano saem do motor, e os exemplos prontos do
// servidor: continuam como estão.
export const simulador = {
  abas: {
    rotulo: 'Seções do simulador',
    rota: 'Rota',
    conversa: 'Conversa de teste',
    busca: 'Busca',
    imagem: 'Imagem',
    video: 'Vídeo',
  },

  formulario: {
    titulo: 'Requisição de teste',
    texto: 'O que o cliente mandaria.',
    chave: 'Chave de API',
    chaveVazio: 'Escolha uma chave',
    chaveRevogada: (nome: string) => `${nome} (revogada)`,
    modelo: 'Modelo pedido',
    /** Com `código` marcado por crases (`rico`). */
    modeloDica: 'Combo, modelo virtual, `prefixo/modelo` ou com conta: `cc/modelo@principal`, `@{principal,time-b}`, `@tag:time`.',
    cliente: 'Cliente (User-Agent)',
    tokens: 'Tokens de entrada',
    contas: 'Cabeçalho X-MR-Accounts',
    contasExemplo: 'principal,time-b',
    sessao: 'Cabeçalho X-MR-Session',
    sessaoExemplo: 'repo-api#feat-42',
    ip: 'IP do cliente',
    ipDica: 'Só pesa se a chave tem lista de IPs; sem IP, ela recusa.',
    imagem: 'Tem imagem',
    pdf: 'Tem PDF',
    schema: 'Pede JSON schema',
    exemplos: 'Exemplos prontos',
    simular: 'Simular rota',
    simulando: 'Simulando…',
  },

  resultado: {
    titulo: 'Resultado',
    atualiza: 'Atualiza a cada simulação.',
    exemplo: 'Um exemplo com a sua configuração; mude o pedido ao lado.',
    semChaves: {
      titulo: 'Nenhuma chave ainda',
      texto: 'O roteador decide pela chave: crie uma em Chaves de API para simular.',
    },
    semRequisicao: {
      titulo: 'Monte uma requisição',
      texto: 'Escolha a chave e o modelo ao lado.',
    },
    chaveSumiu: {
      titulo: 'Chave não encontrada',
      texto: 'A chave da URL não existe mais. Escolha outra ao lado.',
    },

    // Cabeçalho do resultado: sem rota, ou a rota escolhida com o custo da entrada.
    semRota: 'Sem rota',
    resposta: (http: number) => `resposta ${http}`,
    nenhumaConta: 'nenhuma conta disponível',
    nenhumEstagio: 'Nenhum estágio tem conta que possa atender agora.',
    rotaEscolhida: 'Rota escolhida',
    estagioDaRota: (n: number) => `estágio ${n}`,
    p95: (ms: string) => `p95 de ${ms}`,
    afinidade: 'afinidade de sessão ligada',
    custoDaEntrada: 'Custo da entrada',
    semPreco: 'modelo sem preço no catálogo',
    semCusto: (equivalente: string) => `sem custo por uso; por API seria ${equivalente}`,
    tokensDeEntrada: (tokens: string) => `${tokens} tokens; a saída depende da resposta`,

    passoAPasso: 'Passo a passo',

    candidatas: 'Candidatas por estágio',
    estagio: (n: number) => `Estágio ${n}`,
    colunas: { conta: 'Conta', situacao: 'Situação', motivo: 'Motivo' },
    escolhida: 'escolhida',
    candidata: (n: number) => `candidata #${n}`,
    fora: 'fora',
    semContas: 'Nenhuma conta neste alvo.',

    chamada: {
      titulo: 'A mesma chamada, de verdade',
      terminal: 'Terminal',
      nota: 'Sem o X-MR-Dry-Run, a chamada vai ao provedor. Com X-MR-Explain: 1, o rastro volta no cabeçalho X-MR-Trace. Os dois exigem a chave com o diagnóstico ligado (Chaves de API → Segurança).',
      conversar: 'Conversar com essa rota',
    },
  },

  conversa: {
    titulo: 'Conversa de teste',
    texto: 'Passa pelo roteador de verdade, com a chave escolhida.',
    chave: 'Chave',
    modelo: 'Modelo',
    modeloVazio: 'modelo ou combo',
    aviso: 'Vai ao provedor de verdade: gasta do orçamento da chave e aparece em Requisições como “conversa de teste”.',
    pensando: 'Pensando…',
    mensagem: 'Mensagem',
    escreva: 'Escreva uma mensagem… (Enter envia, Shift+Enter quebra linha)',
    novaConversa: 'Nova conversa',
    enviar: 'Enviar',
    enviando: 'Enviando…',
    respostaVazia: '(resposta vazia)',
    semChaves: {
      titulo: 'Nenhuma chave ativa',
      texto: 'A conversa passa pelo roteador com uma chave: crie uma em Chaves de API.',
    },
    faltaOModelo: {
      titulo: 'Falta o modelo',
      mensagem: 'Informe o modelo (ou combo) que a conversa vai pedir.',
    },
    naoFoiPossivelEnviar: 'Não foi possível enviar',

    ultima: {
      titulo: 'Última resposta',
      texto: 'O que o roteador anotou desta requisição.',
      vazio: { titulo: 'Nenhuma mensagem ainda', texto: 'Envie uma mensagem para ver a rota, os tokens e o custo.' },
      resultado: 'Resultado',
      respondeu: (status: number) => `respondeu (${status})`,
      recusado: (status: number) => `recusado (${status})`,
      conta: 'Conta',
      modelo: 'Modelo',
      tokens: 'Tokens',
      entrada: (n: string) => `${n} entrada`,
      saida: (n: string) => `${n} saída`,
      custo: 'Custo',
      semCusto: (equivalente: string) => `sem custo por uso (por API seria ${equivalente})`,
      tempo: 'Tempo',
      verEmRequisicoes: 'Ver em Requisições',
    },
  },

  /** Busca, imagem e vídeo: o aviso de quando não há chave ativa (a conversa tem o próprio). */
  semChavesDeMidia: {
    titulo: 'Nenhuma chave ativa',
    texto: 'O teste passa pelo roteador com uma chave: crie uma em Chaves de API.',
  },

  busca: {
    titulo: 'Busca na web',
    texto: 'A consulta passa pelo roteador de verdade, com a chave escolhida, e vai ao provedor que busca.',
    chave: 'Chave',
    provedor: 'Provedor',
    automatico: 'Automático (o primeiro da rota)',
    consulta: 'O que buscar',
    consultaExemplo: 'Ex.: o que mudou no Next.js 16',
    aviso: 'Vai ao provedor de verdade: gasta do orçamento da chave e aparece em Requisições como “teste de mídia”.',
    buscar: 'Buscar',
    buscando: 'Buscando…',
    naoFoiPossivel: 'Não foi possível buscar',
    resultados: {
      titulo: 'Resultados',
      texto: 'As fontes que o provedor devolveu.',
      vazio: { titulo: 'Nenhuma busca ainda', texto: 'Escreva uma consulta e clique em Buscar.' },
      nenhum: 'O provedor respondeu, mas sem resultados.',
    },
  },

  imagem: {
    titulo: 'Geração de imagem',
    texto: 'O pedido passa pelo roteador de verdade, com a chave escolhida, e vai ao provedor que gera imagem.',
    chave: 'Chave',
    modelo: 'Modelo',
    modeloExemplo: 'prefixo/modelo, como openai/gpt-image-1',
    descricao: 'Descrição',
    descricaoExemplo: 'Ex.: um gato astronauta, ilustração em aquarela',
    aviso: 'Imagem é cobrada pelo provedor: gasta do orçamento da chave e aparece em Requisições como “teste de mídia”.',
    gerar: 'Gerar imagem',
    gerando: 'Gerando…',
    naoFoiPossivel: 'Não foi possível gerar',
    resultado: {
      titulo: 'Imagem',
      texto: 'A figura que o provedor devolveu.',
      vazio: { titulo: 'Nenhuma imagem ainda', texto: 'Informe o modelo, descreva e clique em Gerar imagem.' },
      semImagem: 'O provedor respondeu, mas sem imagem.',
      alt: 'Imagem gerada pelo teste',
    },
  },

  video: {
    titulo: 'Geração de vídeo',
    texto: 'O vídeo é um job no provedor: cria, acompanha e baixa pelo roteador, com a chave escolhida.',
    chave: 'Chave',
    modelo: 'Modelo',
    modeloExemplo: 'com o provedor na frente: openrouter/google/veo-3.1',
    descricao: 'Descrição',
    descricaoExemplo: 'Ex.: um cachorro correndo na praia ao pôr do sol',
    aviso: 'O provedor cobra assim que o vídeo é criado, mesmo que você feche esta aba. A geração leva alguns minutos.',
    gerar: 'Gerar vídeo',
    gerando: 'Enviando…',
    naoFoiPossivel: 'Não foi possível criar o vídeo',
    resultado: {
      titulo: 'Vídeo',
      texto: 'O andamento e, pronto, o arquivo.',
      vazio: { titulo: 'Nenhum vídeo ainda', texto: 'Informe o modelo, descreva e clique em Gerar vídeo.' },
      id: 'Id do vídeo',
      andamento: 'Andamento',
      custo: 'Custo informado',
      consultando: 'Consulta sozinha a cada 10 segundos.',
      baixar: 'Baixar o arquivo',
      semResposta: 'Não consegui consultar o provedor agora; tento de novo em instantes.',
      estado: { pending: 'Na fila', in_progress: 'Gerando', completed: 'Pronto', failed: 'Falhou', cancelled: 'Cancelado', expired: 'Expirado' } as Record<string, string>,
    },
  },
};

export type TextosDoSimulador = typeof simulador;
