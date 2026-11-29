// Buscador e testador de modelos (`src/app/(painel)/provedores/buscador-de-modelos.tsx`): o modal de busca, o botão e o
// resultado do teste de um modelo e o seletor de conta. Os botões de sempre (Fechar, Tentar de novo) moram em `comum.ts`.
export const buscador = {
  /** O rótulo do botão que abre o modal, quando quem o põe na tela não dá outro. */
  buscar: 'Buscar modelos',

  /** Um serviço que o modelo faz além de conversar (só em provedor de mídia). A chave é o código do serviço. */
  servico: {
    fala: 'fala',
    transcricao: 'transcrição',
  },

  /** De onde veio o modelo da lista. A chave é o código da origem. */
  origem: {
    'ao-vivo': 'lista ao vivo',
    catalogo: 'catálogo do motor',
    ambos: 'ao vivo e no catálogo',
    manual: 'acrescentado à mão',
  },

  /** O resultado do teste, escrito na linha do modelo. */
  teste: {
    pelaConta: (conta: string) => `pela conta ${conta}`,
    respondeu: (tempo: string) => `Respondeu em ${tempo}`,
    provedorServiu: (modelo: string) => `o provedor serviu ${modelo}`,
  },

  /** O botão "Testar" de um modelo e a dica dele. */
  testar: {
    botao: 'Testar',
    testando: 'Testando…',
    aria: (modelo: string) => `Testar ${modelo}`,
    semConta: 'Conecte uma conta para testar',
    /** `frase` é o que o teste manda dizer; `caracteres` é o que isso gasta do crédito. */
    fala: (frase: string, caracteres: number) => `Gera “${frase}” com uma voz da conta (${caracteres} caracteres do crédito)`,
    conversa: 'Manda “ping” pedindo 1 token a este modelo',
  },

  /** O seletor da conta pela qual testar e o que se diz de uma conta fora do ar. */
  conta: {
    testarPela: 'Testar pela conta',
    pausada: 'pausada',
    comErro: 'com erro',
    emEspera: 'em espera',
  },

  /** A situação da lista ao vivo de um provedor, acima das linhas dele. */
  aoVivo: {
    /** `modelos` já vem contado ("12 modelos"). */
    ok: (modelos: string, conta: string) => `Ao vivo: ${modelos} pela conta ${conta}, somados ao catálogo do motor.`,
    falhou: (conta: string, motivo: string) => `A lista ao vivo falhou pela conta ${conta} (${motivo}). Mostrando o catálogo do motor.`,
    semLista: 'Este provedor não publica a lista de modelos: mostrando o catálogo do motor.',
    semConta: 'Sem conta conectada: só o catálogo do motor, e o teste fica indisponível.',
    /** Acrescenta-se depois da frase de cima, nos provedores que repassam qualquer id. */
    qualquerIdSozinho: 'Aceita qualquer id: digite o id completo na busca para testar ou acrescentar.',
    qualquerIdComFiltro: 'Aceita qualquer id: escolha este provedor no filtro e digite o id completo.',
  },

  modal: {
    titulo: {
      provedor: (nome: string) => `Modelos de ${nome}`,
      todos: 'Buscar modelos nos provedores',
    },
    texto: 'O que o provedor lista agora, somado ao catálogo do motor. Testar manda “ping” pedindo 1 token pela conta escolhida.',
    buscar: 'Buscar modelo',
    exemploDeBusca: 'id ou nome do modelo',
    renovar: 'Perguntar a lista ao provedor de novo',
    provedor: 'Provedor',
    todosOsProvedores: 'Todos os provedores',
    mostrar: 'Quais modelos mostrar',
    carregando: 'Perguntando a lista aos provedores…',
    falhou: 'Não foi possível buscar os modelos',
    /** O recorte de cima da lista, na ordem em que aparece. */
    recorte: {
      todos: 'Todos',
      novos: 'Não servidos',
      servidos: 'Servidos',
    },
    nenhum: 'Nenhum modelo encontrado',
    nenhumNaLista: 'Nenhum modelo nesta lista.',
    confiraOIdSemEspaco: 'Confira o id: ele não tem espaço.',
    confiraOId: 'Confira o id. Para um id que nenhuma lista tem, escolha o provedor no filtro e digite o id completo.',
    mostrando: (limite: number, total: number) => `Mostrando ${limite} de ${total}. Digite parte do id para afinar.`,
    rodapeDeQuemEdita: 'Acrescentar grava na hora: o modelo entra na lista servida do provedor.',
    rodapeDeQuemLe: 'Acrescentar pede o papel de quem edita o roteamento.',
  },

  linha: {
    /** O detalhe do id que a pessoa digitou e que nenhuma lista tem. */
    idDigitado: 'id digitado: teste antes de acrescentar',
    contexto: (tokens: string) => `${tokens} de contexto`,
    removido: 'removido deste provedor',
    servido: 'Servido',
    acrescentar: 'Acrescentar',
    acrescentando: 'Acrescentando…',
    acrescentarAria: (modelo: string) => `Acrescentar ${modelo}`,
    jaServido: (modelo: string) => `${modelo} já estava servido.`,
    acrescentado: (modelo: string) => `${modelo} acrescentado: já vale para as próximas requisições.`,
  },
};

export type TextosDoBuscador = typeof buscador;
