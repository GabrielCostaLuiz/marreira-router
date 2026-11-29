// O que se repete em toda tela do painel: o verbo dos botões, o estado de quem está enviando, o nome dos campos de
// sempre e as palavras que acompanham um número. Texto que só existe numa tela mora no dicionário dela.

/** Singular e plural de uma palavra, para `formato.plural(n, ...par)`: "1 conta", "3 contas". */
export type Par = [um: string, varios: string];

export const comum = {
  fechar: 'Fechar',
  cancelar: 'Cancelar',
  salvar: 'Salvar',
  salvando: 'Salvando…',
  editar: 'Editar',
  excluir: 'Excluir',
  remover: 'Remover',
  copiar: 'Copiar',
  tentarDeNovo: 'Tentar de novo',

  naoFoiPossivelSalvar: 'Não foi possível salvar',
  naoFoiPossivelExcluir: 'Não foi possível excluir',
  naoFoiPossivelRemover: 'Não foi possível remover',

  nome: 'Nome',
  descricao: 'Descrição',
  acoes: 'Ações',
  nunca: 'nunca',

  plural: {
    conta: ['conta', 'contas'] as Par,
    provedor: ['provedor', 'provedores'] as Par,
    chave: ['chave', 'chaves'] as Par,
    modelo: ['modelo', 'modelos'] as Par,
    combo: ['combo', 'combos'] as Par,
    estagio: ['estágio', 'estágios'] as Par,
    tentativa: ['tentativa', 'tentativas'] as Par,
  },
};

export type TextosComuns = typeof comum;
