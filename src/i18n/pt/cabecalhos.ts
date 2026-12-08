// Texto fixo do cabeçalho de cada tela: fonte única da página e do esqueleto dela (`loading.tsx`), para o carregamento
// mostrar o mesmo título e a mesma descrição, sem pulo quando a página chega. Texto que depende do banco (nome da chave,
// do combo, saudação da visão geral) fica na página; aqui só entra o que é igual para todo mundo. Trecho entre crases
// sai como código (`rico`, de `src/i18n/rico.tsx`).
export type TextoDoCabecalho = { sobretitulo: string; titulo: string; descricao: string | null };

export const cabecalhos = {
  requisicoes: {
    sobretitulo: 'Operação',
    titulo: 'Requisições',
    descricao: 'Cada chamada com a rota que tomou, quantas tentativas levou e quanto custou. Clique numa linha para ver o rastro da decisão.',
  },
  simulador: {
    sobretitulo: 'Operação',
    titulo: 'Simulador de rota',
    descricao: 'Monte uma requisição e veja, sem chamar nenhum provedor, qual conta atenderia e por quê. Na API, o mesmo resultado sai com o cabeçalho `X-MR-Dry-Run: 1`.',
  },
  conversaDeTeste: {
    sobretitulo: 'Operação',
    titulo: 'Simulador de rota',
    descricao: 'Converse pelo roteador de verdade, com a chave escolhida, e veja qual conta respondeu, os tokens e o custo.',
  },
  buscaDeTeste: {
    sobretitulo: 'Operação',
    titulo: 'Simulador de rota',
    descricao: 'Busque na web pelo roteador de verdade, com a chave escolhida, e veja as fontes que o provedor devolveu.',
  },
  imagemDeTeste: {
    sobretitulo: 'Operação',
    titulo: 'Simulador de rota',
    descricao: 'Gere uma imagem pelo roteador de verdade, com a chave escolhida, e veja o resultado.',
  },
  videoDeTeste: {
    sobretitulo: 'Operação',
    titulo: 'Simulador de rota',
    descricao: 'Crie um vídeo pelo roteador de verdade, acompanhe o andamento e veja o arquivo pronto.',
  },
  saude: {
    sobretitulo: 'Saúde',
    titulo: 'Saúde das contas',
    descricao: 'Como cada conta está respondendo. Circuito aberto tira a conta da rota até uma resposta boa; espera é a pausa automática depois de um 429.',
  },
  provedores: {
    sobretitulo: 'Roteamento',
    titulo: 'Provedores e contas',
    descricao: 'Cada provedor aceita várias contas. A estratégia escolhe qual conta atende, e o roteador troca sozinho quando uma esgota a cota, falha ou entra em espera.',
  },
  pools: {
    sobretitulo: 'Roteamento',
    titulo: 'Pools de contas',
    descricao: 'Um pool junta contas de um ou vários provedores sob um nome só. Combos, modelos virtuais e chaves apontam para o pool, e quem entra ou sai dele muda em um lugar.',
  },
  combos: {
    sobretitulo: 'Roteamento',
    titulo: 'Combos',
    descricao: 'Um combo é um nome que o cliente chama como se fosse um modelo. Por trás, uma linha de estágios: se o primeiro esgota ou falha, o próximo assume, sem o cliente perceber.',
  },
  combo: {
    sobretitulo: 'Roteamento · Combos',
    titulo: 'Novo combo',
    descricao: 'Monte a linha de cima para baixo. O pedido entra no estágio 1; cada portão diz por que motivo ele desce para o próximo.',
  },
  modelos: {
    sobretitulo: 'Roteamento',
    titulo: 'Modelos',
    descricao: 'Cada modelo tem um nome só, mesmo quando vários provedores o servem. O roteador escolhe por onde ele sai; o preço de referência alimenta o custo e o equivalente de cada requisição.',
  },
  regras: {
    sobretitulo: 'Roteamento',
    titulo: 'Regras',
    descricao: 'Decisões que olham para a requisição antes do combo: quem pediu, o tamanho, se tem imagem, a hora, a chave. Rodam em ordem; filtros e preferências se somam, e a primeira troca de rota vence.',
  },
  chaves: {
    sobretitulo: 'Acesso',
    titulo: 'Chaves de API',
    descricao: 'Cada chave diz exatamente o que alcança: quais contas de cada provedor, quais modelos e combos, quanto pode gastar e de onde pode chamar.',
  },
  novaChave: {
    sobretitulo: 'Acesso · Chaves de API',
    titulo: 'Nova chave de API',
    descricao: 'Escolha, provedor por provedor, quais contas esta chave alcança. O resumo ao lado mostra o alcance real enquanto você marca.',
  },
  // O título da tela leva o nome da chave (montado na página); este é o da aba do navegador.
  editarChave: {
    sobretitulo: 'Acesso · Chaves de API',
    titulo: 'Editar escopo da chave',
    descricao: 'O valor da chave não muda: só o que ela alcança, os limites e a validade.',
  },
  chave: { sobretitulo: 'Acesso · Chave de API', titulo: 'Chave de API', descricao: null },
  endpoint: {
    sobretitulo: 'Acesso',
    titulo: 'Endpoint',
    descricao: 'Onde o roteador atende, em quais formatos, e como um cliente escolhe conta, sessão e estratégia pela própria requisição.',
  },
  integracoes: {
    sobretitulo: 'Acesso',
    titulo: 'Integrações',
    descricao:
      'Aponte suas ferramentas de código para o roteador. Cada uma usa uma chave própria, com o escopo certo, e todas passam pelos mesmos combos. Nada aqui mexe na configuração global da ferramenta.',
  },
  configuracoes: {
    sobretitulo: 'Sistema',
    titulo: 'Configurações',
    descricao: 'Padrões da instância, retenção, trava do login, equipe, importação, auditoria e versão.',
  },
  seguranca: {
    sobretitulo: 'Sistema',
    titulo: 'Segurança da conta',
    descricao: 'Como você entra no painel. O que vale para toda a instância (tempo de sessão, trava por senhas erradas) fica em Configurações.',
  },
} satisfies Record<string, TextoDoCabecalho>;

export type TextosDosCabecalhos = typeof cabecalhos;
export type IdDoCabecalho = keyof TextosDosCabecalhos;
