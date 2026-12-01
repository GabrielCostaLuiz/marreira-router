import type { TextosDosModelos } from '../pt/modelos';

export const modelos = {
  buscar: 'Search in providers',

  abas: {
    rotulo: 'Model sections',
    catalogo: 'Catalog',
    virtuais: 'Virtual models',
  },

  catalogo: {
    colunas: {
      modelo: 'Model',
      familia: 'Family',
      contexto: 'Context',
      entrada: 'Input / 1M',
      saida: 'Output / 1M',
      capacidades: 'Capabilities',
      servidoPor: 'Served by (accounts and attachments)',
    },
    capacidade: { tools: 'Tools', vision: 'Vision', reasoning: 'Reasoning' },
    gratis: 'free',

    buscarModelo: 'Search models',
    familia: 'Family',
    todasAsFamilias: 'All families',
    soComVisao: 'With images only',
    legendaDosAnexos: 'The icons next to each provider show what it receives with that model: images, PDF and audio. No icon means text only. The same model can differ between providers.',
    editar: (id) => `Edit ${id}`,

    semProvedor: 'no provider connected',
    atendendo: (provedor, atendendo, total) => `${provedor}: ${atendendo} of ${total} ${total === 1 ? 'account' : 'accounts'} serving`,

    nenhumEncontrado: { titulo: 'No models found', texto: 'Try another name or clear the filters.' },
    vazio: { titulo: 'Empty catalog', texto: 'Connect a provider: its models come in here with the engine’s reference price.' },

    semPrecoPar: ['served model is', 'served models are'],
    foraDoCatalogo: (contados) => `${contados} outside the catalog, with no known price:`,
    custoSemPreco: 'Their cost shows up as “no price”.',
    tudoNoCatalogo: 'Every model the providers serve is in the catalog.',
  },

  completar: {
    botao: 'Fill in from the engine',
    completando: 'Filling in…',
    naoFoiPossivel: 'Could not complete',
    entraram: ['model joined', 'models joined'],
    titulo: (contados) => `${contados} the catalog`,
    jaCompleto: 'The catalog was already complete',
    criados: (lista) => `With the engine’s reference price and context: \`${lista}\`.`,
    continuam: ['served model still has', 'served models still have'],
    faltamPreco: (contados) => `${contados} no known price: their cost shows up as “no price”.`,
    tudoComPreco: 'Every served model has a price.',
  },

  dialogo: {
    titulo: (id) => `Edit \`${id}\``,
    texto: 'Reference price per million tokens: it is the basis for the cost of pay-per-use accounts and for the “API equivalent” of subscriptions.',
    nomeDeExibicao: 'Display name',
    entrada: 'Input (US$ / 1M)',
    saida: 'Output (US$ / 1M)',
    contexto: 'Context (tokens)',
    contextoDica: 'A request larger than this skips the account, with the reason in the trace.',
    capacidades: 'Capabilities',
    visaoDica: 'Unchecking vision removes images from this model’s routes. Checking it does not make a provider that does not receive them start to.',
    salvar: 'Save model',
    salvo: 'Model saved',
    salvoTexto: (id) => `The price and context of \`${id}\` apply from the next request on. What was already logged does not change.`,
  },

  virtuais: {
    novo: 'New virtual model',
    vazio: {
      titulo: 'No virtual models yet',
      texto: 'Create a stable name (mr/opus) for your tools: changing what sits behind it does not require reconfiguring any of them.',
    },

    cartao: {
      entrega: 'Delivers',
      entregaPadrao: 'the model of each combo stage',
      alvos: 'Targets',
      excluir: (id) => `Delete ${id}`,
    },

    editor: {
      tituloNovo: 'New virtual model',
      tituloEditar: (id) => `Edit ${id}`,
      texto: 'A stable name the client uses. If you switch providers tomorrow, you change it here and no tool needs to be reconfigured.',
      nomeDica: (renomeia) => `Start with mr/ and use lowercase letters, numbers, dots or hyphens.${renomeia ? ' Renaming takes along the keys and rules that cite the name.' : ''}`,
      modeloEntregue: 'Delivered model',
      modeloDeCadaEstagio: 'the one from each combo stage',
      modeloDica: 'The model requested on the targets that are not a combo.',
      descricaoExemplo: 'What this name is for',
      alvosEmOrdem: 'Targets, in order of preference',
      alvos: 'Targets',
      subir: 'Move up',
      descer: 'Move down',
      tirar: 'Remove target',
      nenhumAlvo: 'No targets yet. If the first one fails, the request moves on to the next.',
      tipoDeAlvo: 'Target type',
      alvo: 'Target',
      nadaDesteTipo: 'Nothing of this kind yet',
      adicionar: 'Add target',
      salvar: 'Save',
      criar: 'Create virtual model',
    },

    alvo: {
      tipo: { combo: 'Combo', pool: 'Pool', provider: 'Provider', accounts: 'Account' },
      poolRemovido: 'pool removed',
      provedorTodas: (provedor) => `${provedor} (all accounts)`,
      contaRemovida: 'account removed',
      desligado: (id) => `${id} (turned off)`,
    },

    gravacao: {
      criado: 'Virtual model created',
      salvo: 'Virtual model saved',
      regra: ['rule', 'rules'],
      mensagem: (id, propagou) =>
        `Call \`${id}\` in the \`model\` field. It shows up in \`/v1/models\` for the keys that allow it.${propagou ? ` The new name went along to ${propagou.chaves} and ${propagou.regras}.` : ''}`,
    },

    exclusao: {
      pergunta: (id) => `Delete ${id}?`,
      texto: 'Anyone calling this name starts getting a 404, and it drops off the keys’ model lists. This cannot be undone.',
      botao: 'Delete virtual model',
      excluido: (id) => `${id} deleted`,
    },
  },
} satisfies TextosDosModelos;
