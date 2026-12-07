// Telas de Chaves de API (`src/app/(painel)/chaves/`): a lista, o detalhe, o formulário de criar e editar, o rodízio de
// valor e a revogação. O cabeçalho de cada tela mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`. Trecho
// entre crases sai como <code> (`rico()`). Número e dinheiro chegam já formatados (`useFormato()`, `formatoDoPedido()`).
export const chaves = {
  /** O estado de uma chave, na lista e no detalhe. */
  estado: { ativa: 'Ativa', revogada: 'Revogada' },

  /** O orçamento do mês: sem teto, só rotas sem custo, ou o gasto contra o teto. */
  orcamento: {
    semTeto: 'Sem teto mensal',
    soSemCusto: 'Só rotas sem custo',
    gastoDeTeto: (gasto: string, teto: string) => `${gasto} de ${teto}`,
  },

  /** Quais modelos uma chave aceita, em uma linha (`rotuloDosModelos`). Os combos somam " + 2 combos" por fora. */
  modelos: {
    todosDoAlcance: 'Todos do alcance',
    fixo: (modelo: string) => `Fixo: ${modelo}`,
    padrao: (padroes: string) => `Padrão: ${padroes}`,
  },

  lista: {
    nova: 'Nova chave',
    leituras: {
      ativas: 'Chaves ativas',
      revogadas: (quantas: number) => `${quantas} ${quantas === 1 ? 'revogada' : 'revogadas'} no histórico`,
      comEscopo: 'Com escopo por conta',
      comEscopoMeta: 'escolhem contas específicas',
      comIp: 'Com lista de IP',
      comIpMeta: 'as demais aceitam qualquer origem',
      expiram: 'Expiram em 30 dias',
      expiramMeta: 'rotação sugerida antes',
    },
    colunas: {
      chave: 'Chave',
      alcance: 'Alcance',
      modelos: 'Modelos',
      orcamento: 'Orçamento do mês',
      ultimoUso: 'Último uso',
      expira: 'Expira',
      estado: 'Estado',
    },
    alcance: {
      todasAsContas: (provedor: string) => `${provedor}: todas as contas`,
      contasAlcancadas: (provedor: string, alcancadas: number, total: number) => `${provedor}: ${alcancadas} de ${total} contas`,
      todas: 'todas',
      nenhuma: 'nenhuma conta',
      seletorLiberado: 'seletor do cliente liberado',
    },
    expirou: 'expirou',
    /** `duracao` já vem escrita ("3 h"): quanto falta para o valor anterior deixar de valer. */
    valorAnterior: (duracao: string) => `valor anterior até ${duracao}`,
    vazio: {
      titulo: 'Nenhuma chave ainda',
      texto: 'Crie a primeira chave e aponte seus clientes (Claude Code, Codex, Cursor) para o roteador.',
    },
    rodape: 'O roteador guarda só o hash de cada chave (HMAC-SHA-256 com segredo do cofre). O valor completo aparece uma única vez, na criação ou na rotação.',
  },

  detalhe: {
    /** `quando` já vem escrito pelo formato: "há 3 h". */
    criada: (quando: string) => `criada ${quando}`,
    responsavel: (nome: string) => `responsável: ${nome}`,
    /** `data` é dia e hora no fuso da instância; `quando`, o tempo que falta ("em 3 h"). */
    rotacionada: (data: string, quando: string) => `Rotacionada: o valor anterior ainda autentica como esta chave até ${data} (${quando}).`,
    leituras: {
      requisicoes: 'Requisições · 24 h',
      tokens: 'Tokens · 24 h',
      limitePorMinuto: (tokens: string) => `limite ${tokens}/min`,
      semLimitePorMinuto: 'sem limite por minuto',
      gasto: 'Gasto no mês',
      teto: (teto: string) => `teto ${teto}`,
      bloqueia: 'bloqueia',
      rebaixa: 'rebaixa',
      semTeto: 'sem teto',
      ultimoUso: 'Último uso',
    },
    alcance: {
      titulo: 'Alcance',
      clienteEscolhe: 'o cliente pode escolher entre elas',
      clienteNaoEscolhe: 'o cliente não escolhe conta',
      nenhuma: 'Nenhuma conta no alcance: toda requisição com esta chave é recusada.',
      modelos: 'Modelos',
    },
    /** O cartão de uso da chave: o que ela consumiu no período escolhido. */
    uso: {
      titulo: 'Uso no período',
      /** `chave` é o nome da chave e `periodo`, o `nome` do período ("nos últimos 30 dias"). */
      texto: (chave: string, periodo: string) => `O que ${chave} consumiu ${periodo}.`,
      porModelo: 'Por modelo',
      porRota: 'Por rota',
    },
    recentes: {
      titulo: 'Últimas requisições desta chave',
      abrir: 'Abrir registro',
      hora: 'Hora',
      pedido: 'Pedido',
      rota: 'Rota',
      status: 'Status',
      vazioTitulo: 'Sem requisições ainda',
      vazioTexto: 'Assim que a chave for usada, as chamadas aparecem aqui.',
    },
    limites: {
      titulo: 'Limites',
      porMinuto: 'Por minuto',
      reqETokens: (req: string, tokens: string) => `${req} req · ${tokens} tokens`,
      simultaneas: 'Simultâneas',
      tetoDiario: 'Teto diário',
    },
    seguranca: {
      titulo: 'Segurança',
      expira: 'Expira',
      ips: 'IPs',
      qualquerOrigem: 'qualquer origem',
      diagnostico: 'Diagnóstico',
      diagnosticoLiberado: 'X-MR-Dry-Run e X-MR-Explain liberados',
      desligado: 'desligado',
      elevenlabs: 'ElevenLabs nativo',
      elevenlabsTudo: 'tudo, inclusive clonar e apagar vozes',
      elevenlabsGerar: 'só gerar e ler',
      conteudo: 'Conteúdo',
      conteudoNaoGuardado: 'não guardado (só metadados)',
    },
    comoUsar: {
      titulo: 'Como usar',
      baseUrl: 'Base URL',
      fixando: 'Fixando contas',
      comSeletor: '"model": "cc/claude-opus-5-5@{principal,time-b}"\n# ou\nX-MR-Accounts: principal,time-b',
      semSeletor: '# Esta chave não aceita seletor de conta.\n# Pedidos com @conta recebem 403.',
    },
  },

  editar: {
    titulo: (nome: string) => `Editar escopo de “${nome}”`,
  },

  /** As ações de uma chave já criada: o menu da linha, os botões do detalhe, o rodízio e a revogação. */
  chave: {
    acoes: (nome: string) => `Ações da chave ${nome}`,
    verDetalhes: 'Ver detalhes',
    editarEscopo: 'Editar escopo',
    rotacionar: 'Rotacionar',
    revogar: 'Revogar',

    rotacao: {
      titulo: (nome: string) => `Rotacionar “${nome}”`,
      texto: 'Gera um valor novo com o mesmo escopo, limites e histórico. O valor atual pode continuar valendo por um tempo, para você trocar sem derrubar ninguém.',
      janela: 'O valor atual continua valendo por',
      janelas: { encerrarJa: 'Encerrar já', umaHora: '1 hora', umDia: '24 horas', umaSemana: '7 dias' },
      aviso: 'Durante a janela, o valor antigo autentica como esta mesma chave: escopo, limites e orçamento continuam um só.',
      gerar: 'Gerar valor novo',
      gerando: 'Gerando…',
      naoFoiPossivel: 'Não foi possível rotacionar',
      rotacionada: 'Chave rotacionada',
      /** `quando` é o dia e a hora no fuso da instância, já escritos pelo servidor. */
      anteriorParaEm: (quando: string) => `O valor anterior para de funcionar em ${quando}.`,
      anteriorJaParou: 'O valor anterior já parou de funcionar.',
    },

    /** O valor da chave, mostrado uma única vez (criação e rotação). `antes` é uma frase sem espaço no fim, ou vazio. */
    revelar: {
      mensagem: (antes: string) => `${antes ? `${antes} ` : ''}Copie agora. Depois de fechar, só os últimos 4 caracteres ficam visíveis.`,
      copiarChave: 'Copiar chave',
      variaveis: 'Variáveis de ambiente (clientes compatíveis com OpenAI)',
      guardei: 'Guardei a chave num lugar seguro',
      concluir: 'Concluir',
    },

    revogacao: {
      pergunta: (nome: string) => `Revogar “${nome}”?`,
      consequencia: 'Toda requisição com esta chave passa a receber 401 na hora, inclusive com o valor anterior de uma rotação. Não dá para desfazer: para voltar, crie uma chave nova.',
      botao: 'Revogar chave',
      naoFoiPossivel: 'Não foi possível revogar',
      revogada: 'Chave revogada',
      resumo: (nome: string) => `“${nome}” não autentica mais. Ela continua no histórico para auditoria.`,
    },
  },

  /** O formulário de criar e editar (e o esqueleto dele, que repete os rótulos). */
  formulario: {
    identificacao: {
      titulo: 'Identificação',
      nomeExemplo: 'Claude Code — notebook',
      nomeDica: 'Diga onde ela vai morar; ajuda na hora de revogar.',
      responsavel: 'Responsável',
    },

    contas: {
      titulo: 'Contas que a chave alcança',
      texto: 'Por provedor: nenhuma, todas, contas escolhidas ou por etiqueta. Some pools, se quiser.',
      acessoA: (provedor: string) => `Acesso a ${provedor}`,
      foraDoAutomatico: 'fora do automático',
      modos: { nenhum: 'Sem acesso', todas: 'Todas', escolher: 'Escolher contas', etiqueta: 'Por etiqueta' },
      comAEtiqueta: 'Contas com a etiqueta',
      etiquetaNova: 'Conta nova com a etiqueta entra sozinha.',
      incluirNovas: 'Incluir contas conectadas no futuro',
      /** `contas` já vem contado: "3 contas". */
      presaAsContas: (contas: string) => `Desligado, a chave fica presa às ${contas} de hoje.`,
      semProvedor: { antes: 'Nenhum provedor conectado ainda.', link: 'Conecte um provedor', depois: 'antes de criar a chave.' },
      pools: 'Pools de contas',
      poolsDica: 'Quem entrar ou sair do pool muda o alcance desta chave junto.',
      clienteEscolhe: 'Deixar o cliente escolher contas',
      clienteEscolheTexto: 'Permite `cc/claude-opus-5-5@principal`, `@{a,b}`, `@tag:time` e o cabeçalho `X-MR-Accounts`. O cliente nunca sai do alcance acima.',
    },

    modelos: {
      titulo: 'Modelos e combos',
      texto: 'Dentro das contas alcançadas, o que pode ser pedido.',
      permitidos: 'Modelos permitidos',
      modos: { lista: 'Lista', padrao: 'Padrão' },
      catalogoVazio: 'O catálogo de modelos está vazio. Use “Padrão” com os nomes que o cliente vai pedir.',
      padroes: 'Padrões, separados por vírgula',
      padroesExemplo: 'gpt-*, claude-sonnet-*',
      padroesDica: '`*` vale qualquer trecho. Com prefixo também casa: `cc/claude-*`.',
      combos: 'Combos liberados',
      combosDica: 'Em “Todos do alcance” todo combo passa; em Lista e Padrão, só os marcados.',
      fixo: 'Modelo fixo',
      fixoNenhum: 'Nenhum: respeitar o que o cliente pedir',
      fixoDica: 'Ignora o campo `model` da requisição. Bom para CI e bots.',
    },

    limites: {
      titulo: 'Limites',
      texto: 'Em branco, não limita.',
      rpm: 'Requisições por minuto',
      tpm: 'Tokens por minuto',
      simultaneas: 'Requisições simultâneas',
      tetoDia: 'Teto por dia (US$)',
      tetoMes: 'Teto por mês (US$)',
      tetoMesDica: 'Zero = só rotas sem custo por uso (assinatura, grátis, local).',
      aoAtingir: 'Ao atingir o teto',
      rebaixar: 'Rebaixar para rotas sem custo',
      bloquear: 'Bloquear (402)',
    },

    seguranca: {
      titulo: 'Segurança',
      expiraEm: 'Expira em',
      validades: { seteDias: '7 dias', trintaDias: '30 dias', noventaDias: '90 dias', umAno: '1 ano', nunca: 'Nunca' },
      /** `expiraEm` já vem escrito no fuso da instância, ou é null quando a chave nunca expira. */
      manter: (expiraEm: string | null) => `Manter ${expiraEm ? `(${expiraEm})` : '(nunca)'}`,
      novoPrazo: 'O novo prazo conta a partir de agora.',
      ips: 'IPs e redes permitidos',
      ipsDica: 'Um por linha, IPv4 ou IPv6, com ou sem CIDR. Vazio = qualquer origem.',
      ipInvalido: (ip: string) => `“${ip}” não é um IP ou rede válida`,
      diagnostico: 'Diagnóstico pela API',
      diagnosticoTexto: 'Libera `X-MR-Dry-Run` (o plano, sem chamar provedor) e `X-MR-Explain` (o rastro da decisão). O rastro mostra nome de conta e a mensagem do provedor: deixe desligado em chave de app de terceiro.',
      elevenlabs: 'API nativa do ElevenLabs',
      elevenlabsNiveis: {
        desligado: 'Desligada',
        gerar: 'Só gerar: fala, transcrição, efeitos, música, troca de voz e leitura',
        tudo: 'Tudo: também clonar e apagar vozes, dublagem e agentes',
      },
      elevenlabsDica: 'Em `/v1/elevenlabs/*`, com o SDK oficial apontado para o roteador. “Tudo” deixa a chave clonar e apagar vozes, criar dublagens e agentes na conta do ElevenLabs.',
    },

    /** O resumo "Alcance desta chave", ao lado, que se atualiza enquanto a pessoa marca. */
    resumo: {
      titulo: 'Alcance desta chave',
      texto: 'Atualiza enquanto você marca.',
      semNome: 'Chave sem nome',
      nenhuma: 'Nenhuma conta no alcance ainda.',
      contas: 'Contas',
      modelos: 'Modelos',
      modeloFixo: (modelo: string) => `fixo: ${modelo}`,
      todosDoAlcance: 'todos do alcance',
      padraoVazio: 'padrão vazio',
      limites: 'Limites',
      reqPorMinuto: (rpm: string) => `${rpm} req/min`,
      porMes: (valor: string) => `${valor}/mês`,
      semTetoMensal: 'sem teto mensal',
      expira: 'Expira',
      semMudanca: 'sem mudança',
      emDias: (dias: string) => `em ${dias} dias`,
      avisos: {
        semIp: 'Sem lista de IP: qualquer máquina com a chave consegue chamar.',
        semTeto: 'Alcança conta cobrada por uso e não tem teto de gasto.',
        naoExpira: 'Não expira. Prefira 90 dias e rotação.',
        clienteEscolhe: 'O cliente pode restringir contas com @apelido ou X-MR-Accounts, sempre dentro deste alcance.',
      },
    },

    salvarEscopo: 'Salvar escopo',
    criarChave: 'Criar chave',
    gravacao: {
      escopoSalvo: 'Escopo salvo',
      /** `contas` já vem contado: "3 contas". */
      resumo: (nome: string, contas: string) => `“${nome}” agora alcança ${contas}. Vale na próxima requisição; o valor da chave não mudou.`,
      naoFoiPossivelCriar: 'Não foi possível criar a chave',
      criada: 'Chave criada',
    },
  },
};

export type TextosDasChaves = typeof chaves;
