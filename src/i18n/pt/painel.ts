// O que o servidor do painel (`src/server/painel/`) escreve para uma tela mostrar, quando não dá para a tela montar
// sozinha: avisos da Visão geral, exemplos do Simulador, resultado de teste de conta. Sai no idioma de quem olha.
const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const painel = {
  /** O que aparece no lugar de algo que já não existe. */
  sumiu: { conta: 'conta removida', chave: 'chave removida', pool: 'pool removido' },
  semChave: 'sem chave',
  clienteDesconhecido: 'desconhecido',
  provedorInteiro: (nome: string) => `${nome} (todas as contas)`,
  chaveRevogada: (nome: string) => `${nome} (revogada)`,
  sim: 'sim',
  nao: 'não',

  /** "O que pede você agora", na Visão geral. */
  atencao: {
    verConta: 'Ver conta',
    verChave: 'Ver chave',
    foraDaRota: (conta: string) => `${conta} está fora da rota`,
    foraDaRotaTexto: 'A conta falhou e saiu da rota.',
    emEspera: (conta: string) => `${conta} em espera`,
    emEsperaTexto: (volta: string | null) => `${volta ? `Volta sozinha ${volta}` : 'Volta sozinha'}; o tráfego já foi para as outras contas.`,
    modelosEmEspera: (conta: string, modelo: string, n: number) => `${conta}: ${n === 1 ? `${modelo} em espera` : `${n} modelos em espera`}`,
    modelosEmEsperaTexto: (modelo: string, volta: string) => `${modelo} volta sozinho ${volta}; os outros modelos da conta seguem servindo.`,
    circuitoAberto: (conta: string) => `${conta} com o circuito aberto`,
    circuitoAbertoTexto: 'Falhou seguidas vezes; o roteador tenta de novo sozinho depois da espera.',
    cota: (conta: string, pct: string) => `${conta} com ${pct} da cota`,
    cotaTexto: (janela: string, renova: string | null) => `${janela}${renova ? `, renova ${renova}` : ''}. A estratégia ciente de cota está poupando esta conta.`,
    token: (conta: string, quando: string) => `Token de ${conta} expira ${quando}`,
    tokenTexto: 'O roteador renova sozinho antes de vencer: em segundo plano se a conta atendeu aqui na última semana; senão, na próxima requisição que a usar.',
    orcamento: (chave: string, pct: string) => `Chave “${chave}” usou ${pct} do orçamento`,
    orcamentoTexto: (gasto: string, teto: string) => `${gasto} de ${teto} no mês.`,
    aoAtingirRebaixa: 'Ao atingir: rebaixa para rotas sem custo.',
    aoAtingirBloqueia: 'Ao atingir: bloqueia (402).',
  },

  /** Os exemplos prontos do Simulador. */
  exemplos: {
    combo: (id: string) => `Combo ${id}`,
    conta: 'Conta específica',
    automatico: 'Automático (sem prefixo)',
    contextoGigante: 'Contexto gigante',
    comImagem: 'Com imagem',
    comSchema: 'Com JSON schema',
    modeloInexistente: 'Modelo que não existe',
    /** O nome pedido nesse exemplo (vai no campo `model`). */
    modeloInexistenteId: 'modelo-que-nao-existe',
    agenteComSchema: 'meu-app/1.0',
    chaveRevogada: 'Chave revogada',
  },

  conversa: {
    respondeu: (status: number) => `O roteador respondeu ${status}.`,
  },

  testes: {
    semCotaPorApi: 'O provedor não informa a cota por API.',
    cotaNaoLida: (motivo: string) => `Não foi possível ler a cota: ${motivo}`,
    semVozParaTestar: (motivo: string) => `o teste usa a primeira voz da conta, e ${motivo}. Pela API, com o id da voz em voice, a fala depende só da permissão de fala`,
    nenhumaVoz: 'a conta não tem nenhuma voz: adicione uma voz no ElevenLabs para testar a fala',
    gerou: (frase: string, voz: string) => `gerou “${frase}” com a voz ${voz}`,
  },

  /** Recusa das rotas de envio de arquivo do painel. */
  envio: {
    recusado: 'Pedido recusado',
    soOPainel: 'Esta rota só atende o próprio painel.',
    outraOrigem: 'Origem diferente do painel.',
    audiosGrandes: 'Áudios grandes demais',
    audiosGrandesTexto: 'Os áudios passam de 50 MB juntos. Envie menos amostras ou amostras mais curtas.',
    conversaAnexosGrandes: 'Anexos grandes demais',
    conversaAnexosGrandesTexto: 'A soma dos anexos da conversa passa de 8 MiB.',
  },

  /** Prévia e resultado da importação do 9router. */
  importacao: {
    prefixoOcupado: (prefixo: string) => `O prefixo ${prefixo}/ já é de outro provedor aqui.`,
    provedorDesconhecido: (provedor: string) => `O motor não conhece o provedor “${provedor}”.`,
    contaJaExiste: (prefixo: string, identificacao: string) => `Já existe uma conta ${prefixo}/ com ${identificacao}.`,
    ignorado: {
      semConta: (provedor: string) => `nenhuma conta de ${provedor} aqui`,
      provedor: 'provedor desconhecido',
      naoServe: (provedor: string) => `${provedor} não serve esse modelo aqui`,
      estagiosDemais: (max: number) => `o combo aqui vai até ${max} estágios`,
    },
    estrategia: (nome: string) => `A estratégia “${nome}” do combo não existe aqui: os modelos viram estágios em ordem (o próximo entra quando o anterior falha).`,
    mesmoToken:
      'As contas de assinatura (OAuth) vêm com o MESMO refresh token do 9router. Se os dois renovarem o token, o provedor pode derrubar a sessão (o Codex troca o refresh token a cada renovação). Depois de importar, desligue essas contas no 9router de origem ou refaça o login aqui.',
    chavesAntigas: (n: number) => (n === 1 ? 'A chave de API antiga não vem (não tem escopo): a importação pode gerar uma nova.' : `As ${n} chaves de API antigas não vêm (não têm escopo): a importação pode gerar uma nova.`),
    historico: (registros: number) => `O histórico de uso (${qtd(registros, 'registro', 'registros')}) fica no 9router.`,
    compativeis: (n: number) => `${qtd(n, 'provedor compatível próprio', 'provedores compatíveis próprios')}: crie em Provedores com o mesmo endereço.`,
    modelosProprios: (provedor: string, n: number) => `Modelos próprios de ${provedor} (${n}): o arquivo não tem conta desse provedor.`,
    semEquivalente: (ajuste: string) => `Sem equivalente direto: ${ajuste}.`,
    ajustes: {
      raciocinio: 'raciocínio forçado por provedor (ajuste em cada provedor aqui)',
      visao: 'adaptador de visão (aqui a candidata sem visão sai sozinha do pedido com imagem)',
    },
    descricaoDoCombo: (nome: string) => `Importado do 9router (“${nome}”).`,
    nomeDaChave: 'Importada do 9router',
    comboFalhou: (combo: string, motivo: string) => `Combo ${combo}: ${motivo}`,
  },
};

export type TextosDoPainel = typeof painel;
