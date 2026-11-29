import type { TextosComuns } from '../pt/comum';

export const comum = {
  fechar: 'Close',
  cancelar: 'Cancel',
  salvar: 'Save',
  salvando: 'Saving…',
  editar: 'Edit',
  excluir: 'Delete',
  remover: 'Remove',
  copiar: 'Copy',
  tentarDeNovo: 'Try again',

  naoFoiPossivelSalvar: 'Could not save',
  naoFoiPossivelExcluir: 'Could not delete',
  naoFoiPossivelRemover: 'Could not remove',

  nome: 'Name',
  descricao: 'Description',
  acoes: 'Actions',
  nunca: 'never',

  plural: {
    conta: ['account', 'accounts'],
    provedor: ['provider', 'providers'],
    chave: ['key', 'keys'],
    modelo: ['model', 'models'],
    combo: ['combo', 'combos'],
    estagio: ['stage', 'stages'],
    tentativa: ['attempt', 'attempts'],
  },
} satisfies TextosComuns;
