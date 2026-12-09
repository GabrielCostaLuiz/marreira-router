// Tela de Provedores (`src/app/(painel)/provedores/`): a lista, a página de um provedor (cabeçalho, ajustes), o catálogo e
// o diálogo de conectar conta e o login pela conta da assinatura. O cabeçalho da lista mora em `cabecalhos.ts`, a tabela
// de contas em `contas.ts`, as vozes em `vozes.ts` e os botões de sempre em `comum.ts`. Trecho entre crases sai como
// código (`rico()`, de `src/i18n/rico.tsx`); o que a pessoa digita (prefixo, apelido, endereço) fica fora do dicionário,
// no `<code>` da tela.
import type { Par } from './comum';

export const provedores = {
  /** A lista: as leituras por tipo, o cartão de cada provedor e o vazio. */
  lista: {
    nenhumProvedor: 'nenhum provedor',
    vazio: {
      titulo: 'Nenhum provedor conectado',
      comPermissao: 'Conecte o primeiro provedor para o roteador ter por onde mandar as requisições.',
      semPermissao: 'Peça a quem administra a instância para conectar um provedor.',
    },
    cartao: {
      foraDoAutomatico: 'Fora do automático',
      semContas: 'Nenhuma conta: o provedor não atende.',
      semCota: 'Sem cota por janela: limitado por requisições por minuto.',
      /** `quando` já vem escrito pelo formato: "em 2 h". */
      renova: (quando: string) => `renova ${quando}`,
      afinidade: 'Afinidade',
      /** Os dois números já vêm escritos pelo formato ("1,2 mil", "3 mi"). */
      consumo: (requisicoes: string, tokens: string) => `${requisicoes} req · ${tokens} tokens/24 h`,
    },
  },

  /** A página de um provedor: cabeçalho, avisos e o cartão de contas (a tabela mora em `contas.ts`). */
  detalhe: {
    /** Título da aba. */
    titulo: (id: string) => `Provedor ${id}`,
    prefixo: (id: string) => `prefixo ${id}/`,
    /** `id` é o prefixo do provedor (só letras minúsculas, números e hífen). */
    comoChamar: (id: string) => `Chame \`${id}/<modelo>\` para a estratégia escolher, ou \`${id}/<modelo>@<apelido>\` para fixar uma conta, se a chave permitir.`,
    endereco: 'Endereço',
    servicos: (lista: string) => `Serviços da API: ${lista}.`,
    voltar: 'Provedores',
    avisoDaAssinatura: 'Assinatura fora do app oficial',
    atencao: 'Atenção',
    contas: {
      titulo: 'Contas',
      /** `contas` já vem contado e no plural certo: "3 contas". */
      resumo: (contas: string) => `${contas}. A prioridade vale para a estratégia Prioridade e como desempate nas outras.`,
      vazioTitulo: 'Nenhuma conta',
      vazioTexto: 'Sem conta, o provedor não atende. Adicione a primeira para ele entrar na rota.',
    },
    /** O cartão de estatísticas do provedor: o que ele processou no período escolhido. */
    estatisticas: {
      titulo: 'Estatísticas',
      /** `provedor` é o nome do provedor e `periodo`, o `nome` do período ("nos últimos 30 dias"). */
      texto: (provedor: string, periodo: string) => `O que ${provedor} processou ${periodo}.`,
      porConta: 'Por conta',
      porModelo: 'Por modelo',
    },
  },

  /** Os três cartões de ajustes da página de um provedor (e o esqueleto deles). */
  ajustes: {
    escolha: {
      titulo: 'Como escolher a conta',
      texto: (id: string) => `Vale para pedidos com \`${id}/\` e para modelos sem prefixo.`,
      estrategia: 'Estratégia',
      afinidade: 'Afinidade de sessão',
      afinidadeDica: 'Mesma sessão, mesma conta: preserva o cache de prompt do provedor.',
      automatico: 'Roteamento automático',
      automaticoDica: 'Atende pedidos de modelo sem prefixo e entra em modelos virtuais.',
    },
    modelos: {
      titulo: 'Modelos servidos',
      ligados: (ligados: number, total: number) => `${ligados} de ${total} ligados. Desligue o que não quer expor.`,
      nenhumLigado: 'Nenhum ligado: o provedor só atende pedido com o prefixo explícito.',
      buscar: 'Buscar',
      /** `tokens` já vem escrito pelo formato: "128 mil". */
      contexto: (tokens: string) => `${tokens} de contexto`,
      foraDoCatalogo: 'fora do catálogo de modelos',
      servir: (id: string) => `Servir ${id}`,
      remover: (id: string) => `Remover ${id} deste provedor`,
      removerTitulo: 'Remover deste provedor',
      vazio: 'Este provedor aceita qualquer modelo pelo prefixo. Busque ou digite os que devem entrar no automático.',
      acrescentarModelo: 'Acrescentar modelo',
      idDoModelo: 'id do modelo no provedor',
      modeloDigitado: 'o modelo digitado',
      acrescentar: 'Acrescentar',
      acrescentando: 'Acrescentando…',
      nota: 'Acrescentar e remover gravam na hora. Ligar e desligar valem quando você salvar os ajustes.',
      jaServido: (modelo: string) => `${modelo} já estava servido.`,
      acrescentado: (modelo: string) => `${modelo} acrescentado: já vale para as próximas requisições.`,
      removido: (modelo: string) => `${modelo} removido deste provedor.`,
      desfazer: 'Desfazer',
      voltou: (modelo: string) => `${modelo} voltou para o provedor.`,
    },
    resiliencia: {
      titulo: 'Resiliência',
      texto: 'Quando desistir de uma conta e passar para a próxima.',
      tempoLimite: 'Tempo limite (s)',
      tempoLimiteDica: 'Até a resposta começar a chegar.',
      tentativas: 'Novas tentativas',
      tentativasDica: 'Na mesma conta, antes de passar à próxima, quando o provedor responde erro 5xx. Tempo esgotado, limite e credencial passam direto.',
    },
    gravacao: {
      salvar: 'Salvar ajustes do provedor',
      salvos: 'Ajustes salvos',
      /** `estrategia` é o rótulo dela; `tempoLimite` chega em segundos, como foi digitado. */
      resumo: (estrategia: string, ligados: number, tempoLimite: string, provedor: string) => `${estrategia}, ${ligados} ${ligados === 1 ? 'modelo ligado' : 'modelos ligados'} e tempo limite de ${tempoLimite} s para ${provedor}. Valem a partir da próxima requisição.`,
    },
  },

  /** O que o diálogo de conta e o login pela assinatura repetem. */
  conta: {
    naoFoiPossivelConectar: 'Não foi possível conectar',
    apelido: 'Apelido da conta',
    apelidoRegra: '2 a 24 caracteres: letras minúsculas, números e hífen',
    apelidoPadrao: 'apelido',
    /** Começo da dica do apelido; os dois-pontos e o `<code>` ficam na tela. */
    nomeNoSeletor: 'É o nome no seletor',
    /** O que o cliente escreve para fixar a conta: `prefixo/modelo@apelido`. */
    seletor: (prefixo: string, apelido: string) => `${prefixo}/modelo@${apelido}`,
  },

  /** O botão e o diálogo de conta (conectar, adicionar conta, criar provedor compatível). */
  conectar: {
    botao: 'Conectar provedor',
    adicionarConta: 'Adicionar conta',
    comoConectar: 'Como conectar',
    metodo: { oauth: 'Entrar com a conta', chave: 'Chave de API' },
    formatos: {
      'openai-chat': 'OpenAI · chat/completions',
      'openai-responses': 'OpenAI · responses',
      anthropic: 'Anthropic · messages',
    },
    titulo: {
      compativel: 'Provedor compatível',
      novaConta: 'Nova conta',
    },
    descricao: {
      compativel: 'Um endpoint próprio que fala o formato da OpenAI ou da Anthropic (vLLM, LiteLLM, um gateway da empresa).',
      servidorLocal: 'Aponte para o servidor local. Cada conta é uma máquina.',
      semCredencial: 'Este provedor não pede credencial.',
      oauth: 'Login pela conta da assinatura: sem copiar chave nenhuma.',
      chave: 'A chave vai direto para o cofre cifrado. Depois, só os 4 últimos caracteres ficam visíveis.',
    },
    conectada: {
      titulo: 'Conta conectada',
      /** `ref` é `provedor@apelido`. */
      mensagem: (ref: string) => `\`${ref}\` já entra na rota pela estratégia do provedor. Chaves com “todas as contas” dele passam a usá-la; as com contas escolhidas, não: para essas, edite o escopo.`,
    },
    campos: {
      nomeDoProvedor: 'Nome do provedor',
      nomeDoProvedorExemplo: 'vLLM da empresa',
      prefixo: 'Prefixo',
      prefixoRegra: '2 a 16 caracteres, começando por letra: letras minúsculas, números e hífen',
      prefixoExemplo: 'vllm',
      prefixoPadrao: 'prefixo',
      clienteChama: 'O cliente chama',
      /** O que o cliente escreve para chamar o provedor: `prefixo/modelo`. */
      chamada: (prefixo: string) => `${prefixo}/modelo`,
      formato: 'Formato',
      enderecoBase: 'Endereço base',
      enderecoBaseExemplo: 'http://10.0.0.5:8000/v1',
      enderecoBaseDica: 'Sem o caminho final: o roteador acrescenta /chat/completions, /responses ou /messages.',
      modelos: 'Modelos',
      modelosExemplo: 'qwen3-coder-30b\nllama-4-scout',
      modelosDica: 'Um por linha, como o endpoint os chama.',
      apelidoExemplo: 'trabalho',
      nomeDeExibicao: 'Nome de exibição',
      nomeDeExibicaoExemplo: 'Conta do trabalho',
      etiquetas: 'Etiquetas',
      etiquetasExemplo: 'time, pesado',
      etiquetasDica: 'Separadas por vírgula. Chaves e seletores escolhem por etiqueta: `@tag:time`.',
      enderecoDoServidor: 'Endereço do servidor',
      chave: 'Chave de API',
      chaveExemplo: 'sk-…',
      idDaConta: 'ID da conta (Account ID)',
      idDaContaDica: 'A Cloudflare precisa dele para montar o endereço da API. Está no painel da Cloudflare, na página inicial da conta.',
      /** `opcional`: o provedor compatível aceita endpoint sem chave. */
      chaveDica: (opcional: boolean) => `${opcional ? 'Deixe em branco se o endpoint não pede chave. ' : ''}Guardada com AES-256-GCM; nunca volta para a tela.`,
      teto: 'Teto de gasto por mês (US$)',
      tetoExemplo: 'Sem teto',
      tetoDica: 'Ao atingir, a conta sai da rota até o mês virar.',
    },
    enviar: {
      conectando: 'Conectando…',
      criarProvedor: 'Criar provedor',
      conectarConta: 'Conectar conta',
    },
  },

  /** O catálogo: busca, tipo e um cartão por provedor. */
  catalogo: {
    titulo: 'Conectar provedor',
    texto: 'Escolha de onde vêm os modelos. Depois dá para conectar várias contas do mesmo provedor.',
    buscar: 'Buscar provedor',
    tipo: 'Tipo de provedor',
    todos: 'Todos',
    compativel: {
      selo: 'Compatível',
      titulo: 'Compatível com OpenAI ou Anthropic',
      texto: 'Endpoint próprio: vLLM, LiteLLM, um gateway da empresa.',
      configurar: 'Configurar',
    },
    qualquerModelo: 'qualquer modelo pelo prefixo',
    adicionarOutra: (provedor: string) => `Adicionar outra conta do ${provedor}`,
    conta: 'Conta',
    conectar: 'Conectar',
    vazio: {
      titulo: 'Nenhum provedor encontrado',
      texto: 'Para um endpoint próprio, use “Compatível com OpenAI ou Anthropic”.',
    },
  },

  /** O login pela conta da assinatura (OAuth), dentro do diálogo de conta. */
  login: {
    naoConcluido: 'O login não foi concluído',
    naoComecou: 'O login não começou',
    entrarDeNovo: (provedor: string) => `Entre de novo na conta de ${provedor}. O token novo substitui o anterior no cofre; o resto da conta (apelido, etiquetas, prioridade) fica como está.`,
    entrar: (provedor: string) => `Entre na sua conta de ${provedor}. O token vai direto para o cofre cifrado e o roteador o renova sozinho antes de vencer.`,
    apelidoExemplo: 'automático',
    apelidoEmBranco: 'Em branco, vem do e-mail da conta.',
    comecando: 'Começando…',
    entrarComAConta: 'Entrar com a conta',
    dispositivo: {
      abra: 'Abra',
      /** Depois do endereço do site, que é um link. */
      eEntre: (provedor: string) => `e entre na sua conta de ${provedor}.`,
      digiteOCodigo: 'Digite este código quando o site pedir:',
      copiarCodigo: 'Copiar o código',
      autorize: 'Autorize o acesso. Este painel percebe sozinho e conecta a conta.',
      aguardando: 'Aguardando a confirmação no site do provedor…',
      abrirSite: 'Abrir o site',
    },
    navegador: {
      /** A frase vai até a pergunta; o link "Abrir o login" e o ponto final ficam na tela. */
      entreNaAba: (provedor: string) => `Entre na sua conta de ${provedor} na aba que abriu. Não abriu?`,
      abrirLogin: 'Abrir o login',
      voltaSozinho: 'Ao terminar, o navegador volta para este painel e a conta conecta sozinha.',
      /** `retorno` é o endereço de retorno que o servidor montou (sem crase nem asterisco). */
      colar: (retorno: string) => `Ao terminar, o navegador vai para um endereço que começa com \`${retorno}\` e **não carrega**. É o esperado: copie o endereço inteiro da barra e cole abaixo.`,
      aguardando: 'Aguardando o login…',
      enderecoDeVolta: 'Endereço de volta',
      enderecoExemplo: (retorno: string) => `${retorno}?code=…&state=…`,
      dica: (voltaSozinho: boolean) => `${voltaSozinho ? 'Só se o navegador não voltar sozinho. ' : ''}O código vale uma vez e expira em minutos.`,
      conectando: 'Conectando…',
      conectar: 'Conectar',
    },
  },

  plural: {
    conectada: ['conectada', 'conectadas'] as Par,
  },
};

export type TextosDosProvedores = typeof provedores;
