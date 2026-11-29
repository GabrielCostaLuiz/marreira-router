// Telas de Combos (`src/app/(painel)/combos/`): a lista, o construtor (novo e editar) e os esqueletos deles. O cabeçalho
// de cada tela mora em `cabecalhos.ts`; os botões e campos de sempre, em `comum.ts`.
export const combos = {
  /** O combo aberto: o título da aba do navegador e o do cabeçalho do construtor. */
  titulo: (nome: string) => `Combo ${nome}`,
  novo: 'Novo combo',

  /** Os três jeitos de montar um combo (só rótulo da lista; quem decide o roteamento são os estágios). */
  tipos: {
    models: { rotulo: 'Cadeia de modelos', descricao: 'Um modelo por estágio; se falhar, tenta o próximo modelo.' },
    accounts: { rotulo: 'Mesmo modelo, várias contas', descricao: 'O mesmo modelo espalhado por contas de provedores diferentes.' },
    hybrid: { rotulo: 'Híbrido', descricao: 'Mistura: cada estágio escolhe modelo e conjunto de contas.' },
  },

  lista: {
    /** O rótulo acessível do trilho de estágios de cada linha. */
    trilho: 'Estágios',
    /** "2/3 contas": quantas contas do estágio atendem agora, do total dele. */
    atendendo: (atendendo: number, total: number) => `${atendendo}/${total} contas`,
    colunas: {
      combo: 'Combo',
      estagios: 'Estágios',
      requisicoes: 'Req. 24 h',
      desvios: 'Desvios',
      ativo: 'Ativo',
    },
    desviosDica: 'Requisições servidas por um estágio depois do primeiro',
    vazio: {
      titulo: 'Nenhum combo',
      texto: 'Monte uma linha de estágios para o cliente chamar por um nome só, com troca automática quando um estágio esgota.',
    },
  },

  /** O que se faz numa linha da lista: ligar e desligar, e o menu da linha. */
  linha: {
    ativo: 'Ativo',
    desligado: 'Desligado',
    /** O rótulo acessível do interruptor e o aviso de quando ele liga. */
    ligou: (id: string) => `Combo ${id} ativo`,
    desligou: (id: string) => `Combo ${id} desligado: chamadas a ele recebem 503`,
    acoes: (id: string) => `Ações do combo ${id}`,
    ver: 'Ver estágios',
    duplicar: 'Duplicar',
    naoFoiPossivelDuplicar: 'Não foi possível duplicar',
  },

  semProvedor: {
    titulo: 'Nenhum provedor conectado',
    texto: 'Um estágio precisa de contas que sirvam o modelo. Conecte um provedor antes de montar o combo.',
  },

  salvar: 'Salvar combo',

  linhaDeEstagios: {
    titulo: 'Linha de estágios',
    texto: 'O roteador percorre na ordem e para no primeiro que responder.',
    pedidoChega: 'Pedido chega',
    adicionar: 'Adicionar estágio',
    semSaida: 'Sem saída',
    semSaidaTexto: 'Se todos os estágios esgotarem, o cliente recebe 503 com o motivo de cada conta e o horário em que a primeira volta.',
  },

  estagio: {
    titulo: (n: number) => `Estágio ${n}`,
    subir: (n: number) => `Subir o estágio ${n}`,
    descer: (n: number) => `Descer o estágio ${n}`,
    duplicar: (n: number) => `Duplicar o estágio ${n}`,
    remover: (n: number) => `Remover o estágio ${n}`,
    modelo: 'Modelo',
    contasQueAtendem: 'Contas que atendem',
    alvoDoEstagio: (n: number) => `Alvo do estágio ${n}`,
    nenhumaContaValida: 'Nenhuma conta válida neste estágio',
    escolhaOModelo: 'Escolha o modelo para ver as contas que atendem.',
    /** O portão entre este estágio e o seguinte (`n` é o número do seguinte). */
    passaPara: (n: number) => `Passa para o estágio ${n} quando`,
  },

  alvo: {
    tipo: { pool: 'Pool', accounts: 'Contas escolhidas', provider: 'Provedor inteiro' },
    pool: 'Pool',
    provedor: 'Provedor',
    /** `contas` já vem contado e no plural certo: "3 contas". */
    servem: (servindo: number, contas: string) => `${servindo} de ${contas} ${servindo === 1 ? 'serve' : 'servem'} este modelo`,
    poolSemContas: 'pool sem contas',
    nenhumaServe: 'nenhuma conta serve este modelo',
    naoServe: 'não serve este modelo',
    semContaConectada: 'sem conta conectada',
    nenhumProvedorServe: 'Nenhum provedor conectado serve este modelo.',
    escolhaOModelo: 'Escolha o modelo para ver as contas que o servem.',

    /** O aviso de quando o alvo mudou sozinho porque o modelo trocou: origem + `modelo` + depois(destino). */
    ajuste: {
      origemPool: (nome: string) => `O pool ${nome} não tem conta que sirva`,
      origemProvedor: (nome: string) => `O provedor ${nome} não serve`,
      origemContas: 'As contas escolhidas não servem',
      destinoPool: (nome: string) => `o pool ${nome}`,
      destinoProvedor: (nome: string) => `o provedor ${nome}`,
      destinoContas: (provedor: string) => `as contas de ${provedor}`,
      quemServe: 'quem serve',
      depois: (destino: string) => `: o estágio passou para ${destino}. Troque se preferir outro.`,
    },
  },

  ajustes: {
    titulo: 'Ajustes do estágio',
    afinidadeLigada: 'afinidade ligada',
    semAfinidade: 'sem afinidade',
    estrategia: 'Estratégia entre as contas',
    tempoLimite: 'Tempo limite (s)',
    tentativas: 'Tentativas no estágio',
    afinidade: 'Afinidade de sessão neste estágio',
    afinidadeDica: 'Mantém a conversa na mesma conta enquanto ela responder.',
  },

  identificacao: {
    titulo: 'Identificação',
    nomeRegra: '2 a 40 caracteres: letras minúsculas, números e hífen',
    nomeExemplo: 'dev-pesado',
    /** `renomeia`: o combo já existe (renomear leva junto quem o cita). */
    nomeDica: (renomeia: boolean) => `É o que o cliente manda no campo \`model\`.${renomeia ? ' Renomear atualiza as chaves, os modelos virtuais e as regras que o citam.' : ''}`,
    descricaoExemplo: 'Para que serve',
    ativo: 'Combo ativo',
    ativoDica: 'Desligado, chamadas a ele recebem 503.',
  },

  previa: {
    titulo: 'Prévia agora',
    texto: 'Quantas contas de cada estágio estão atendendo neste momento.',
    atendendo: (ok: number, total: number) => `${ok} de ${total} ${total === 1 ? 'conta atendendo agora' : 'contas atendendo agora'}`,
    semModelo: 'sem modelo ainda',
  },

  comoChamar: {
    titulo: 'Como chamar',
    corpo: 'Corpo da requisição',
    corpoDeExemplo: (nome: string) => `{\n  "model": "${nome}",\n  "messages": [ … ]\n}`,
    /** "Para escolher contas…: `nome@tag:etiqueta`, se a chave permitir seletor." Antes e depois do trecho de código. */
    escolherContas: 'Para escolher contas dentro do combo:',
    seAChavePermitir: ', se a chave permitir seletor.',
    etiquetaDeExemplo: 'time',
    /** O nome que a prévia mostra enquanto o campo Nome está vazio. */
    nomeEmBranco: 'nome-do-combo',
  },

  gravacao: {
    semContaValida: 'Há estágio sem conta válida',
    /** `lista`: os números dos estágios, já separados por vírgula. */
    semContaValidaTexto: (quantos: number, lista: string) => `${quantos === 1 ? 'O estágio' : 'Os estágios'} ${lista} não ${quantos === 1 ? 'tem' : 'têm'} nenhuma conta que sirva o modelo escolhido. Troque o modelo ou o alvo.`,
    criado: 'Combo criado',
    salvo: 'Combo salvo',
    /** `estagios` já vem contado e no plural certo: "3 estágios". */
    resumoCriado: (id: string, estagios: string) => `\`${id}\` tem ${estagios}. Libere-o nas chaves que devem usá-lo (Modelos e combos, na tela da chave).`,
    resumoSalvo: (id: string, estagios: string) => `\`${id}\` tem ${estagios}. As próximas requisições já seguem a linha nova.`,
  },

  exclusao: {
    pergunta: (nome: string) => `Excluir o combo ${nome}?`,
    /** `chaves` já vem contado ("2 chaves") e `lista` são os nomes delas, separados por vírgula. */
    emChaves: (chaves: string, lista: string) => `Ele está liberado em ${chaves} (${lista}). Elas deixam de enxergá-lo, e chamadas a ele passam a receber 404.`,
    semChaves: 'Chamadas a ele passam a receber 404. Não dá para desfazer.',
    botao: 'Excluir combo',
    excluido: (nome: string) => `Combo ${nome} excluído`,
  },
};

export type TextosDosCombos = typeof combos;
