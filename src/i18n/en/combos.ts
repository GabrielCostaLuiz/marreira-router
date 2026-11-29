import type { TextosDosCombos } from '../pt/combos';

export const combos = {
  titulo: (nome) => `Combo ${nome}`,
  novo: 'New combo',

  tipos: {
    models: { rotulo: 'Model chain', descricao: 'One model per stage; if it fails, the next model is tried.' },
    accounts: { rotulo: 'Same model, several accounts', descricao: 'The same model spread across accounts of different providers.' },
    hybrid: { rotulo: 'Hybrid', descricao: 'A mix: each stage picks its model and its set of accounts.' },
  },

  lista: {
    trilho: 'Stages',
    atendendo: (atendendo, total) => `${atendendo}/${total} ${total === 1 ? 'account' : 'accounts'}`,
    colunas: {
      combo: 'Combo',
      estagios: 'Stages',
      requisicoes: 'Req. 24 h',
      desvios: 'Fallbacks',
      ativo: 'Active',
    },
    desviosDica: 'Requests served by a stage after the first one',
    vazio: {
      titulo: 'No combos',
      texto: 'Build a line of stages so the client can call it by a single name, with automatic switching when a stage runs out.',
    },
  },

  linha: {
    ativo: 'Active',
    desligado: 'Off',
    ligou: (id) => `Combo ${id} active`,
    desligou: (id) => `Combo ${id} turned off: calls to it get a 503`,
    acoes: (id) => `Actions for combo ${id}`,
    ver: 'View stages',
    duplicar: 'Duplicate',
    naoFoiPossivelDuplicar: 'Could not duplicate',
  },

  semProvedor: {
    titulo: 'No provider connected',
    texto: 'A stage needs accounts that serve the model. Connect a provider before building the combo.',
  },

  salvar: 'Save combo',

  linhaDeEstagios: {
    titulo: 'Stage line',
    texto: 'The router goes through them in order and stops at the first one that answers.',
    pedidoChega: 'Request arrives',
    adicionar: 'Add stage',
    semSaida: 'No way out',
    semSaidaTexto: 'If every stage runs out, the client gets a 503 with the reason for each account and the time when the first one comes back.',
  },

  estagio: {
    titulo: (n) => `Stage ${n}`,
    subir: (n) => `Move stage ${n} up`,
    descer: (n) => `Move stage ${n} down`,
    duplicar: (n) => `Duplicate stage ${n}`,
    remover: (n) => `Remove stage ${n}`,
    modelo: 'Model',
    contasQueAtendem: 'Serving accounts',
    alvoDoEstagio: (n) => `Target of stage ${n}`,
    nenhumaContaValida: 'No valid account in this stage',
    escolhaOModelo: 'Pick the model to see the accounts that serve it.',
    passaPara: (n) => `Moves on to stage ${n} when`,
  },

  alvo: {
    tipo: { pool: 'Pool', accounts: 'Selected accounts', provider: 'Whole provider' },
    pool: 'Pool',
    provedor: 'Provider',
    servem: (servindo, contas) => `${servindo} of ${contas} ${servindo === 1 ? 'serves' : 'serve'} this model`,
    poolSemContas: 'pool without accounts',
    nenhumaServe: 'no account serves this model',
    naoServe: 'does not serve this model',
    semContaConectada: 'no account connected',
    nenhumProvedorServe: 'No connected provider serves this model.',
    escolhaOModelo: 'Pick the model to see the accounts that serve it.',

    ajuste: {
      origemPool: (nome) => `The pool ${nome} has no account that serves`,
      origemProvedor: (nome) => `The provider ${nome} does not serve`,
      origemContas: 'The selected accounts do not serve',
      destinoPool: (nome) => `the pool ${nome}`,
      destinoProvedor: (nome) => `the provider ${nome}`,
      destinoContas: (provedor) => `the accounts of ${provedor}`,
      quemServe: 'whoever serves it',
      depois: (destino) => `: the stage moved to ${destino}. Change it if you prefer another.`,
    },
  },

  ajustes: {
    titulo: 'Stage settings',
    afinidadeLigada: 'affinity on',
    semAfinidade: 'no affinity',
    estrategia: 'Strategy across accounts',
    tempoLimite: 'Timeout (s)',
    tentativas: 'Attempts in the stage',
    afinidade: 'Session affinity in this stage',
    afinidadeDica: 'Keeps the conversation on the same account while it keeps answering.',
  },

  identificacao: {
    titulo: 'Identification',
    nomeRegra: '2 to 40 characters: lowercase letters, numbers and hyphens',
    nomeExemplo: 'heavy-dev',
    nomeDica: (renomeia) => `It is what the client sends in the \`model\` field.${renomeia ? ' Renaming updates the keys, virtual models and rules that cite it.' : ''}`,
    descricaoExemplo: 'What it is for',
    ativo: 'Combo active',
    ativoDica: 'When off, calls to it get a 503.',
  },

  previa: {
    titulo: 'Preview now',
    texto: 'How many accounts of each stage are serving right now.',
    atendendo: (ok, total) => `${ok} of ${total} ${total === 1 ? 'account serving now' : 'accounts serving now'}`,
    semModelo: 'no model yet',
  },

  comoChamar: {
    titulo: 'How to call',
    corpo: 'Request body',
    corpoDeExemplo: (nome) => `{\n  "model": "${nome}",\n  "messages": [ … ]\n}`,
    escolherContas: 'To pick accounts inside the combo:',
    seAChavePermitir: ', if the key allows a selector.',
    etiquetaDeExemplo: 'team',
    nomeEmBranco: 'combo-name',
  },

  gravacao: {
    semContaValida: 'A stage has no valid account',
    semContaValidaTexto: (quantos, lista) => `${quantos === 1 ? 'Stage' : 'Stages'} ${lista} ${quantos === 1 ? 'has' : 'have'} no account that serves the chosen model. Change the model or the target.`,
    criado: 'Combo created',
    salvo: 'Combo saved',
    resumoCriado: (id, estagios) => `\`${id}\` has ${estagios}. Allow it on the keys that should use it (Models & combos, on the key screen).`,
    resumoSalvo: (id, estagios) => `\`${id}\` has ${estagios}. The next requests already follow the new line.`,
  },

  exclusao: {
    pergunta: (nome) => `Delete the combo ${nome}?`,
    emChaves: (chaves, lista) => `It is allowed on ${chaves} (${lista}). Those keys stop seeing it, and calls to it start getting a 404.`,
    semChaves: 'Calls to it start getting a 404. This cannot be undone.',
    botao: 'Delete combo',
    excluido: (nome) => `Combo ${nome} deleted`,
  },
} satisfies TextosDosCombos;
