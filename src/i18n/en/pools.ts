import type { TextosDosPools } from '../pt/pools';

export const pools = {
  explicacao: {
    titulo: 'Pool × combo',
    texto: 'A pool answers “which accounts”. A combo answers “which model, in what order, and when to give up”. A combo stage can target a whole pool, hand-picked accounts or a provider.',
  },

  vazio: {
    titulo: 'No pools yet',
    comContas: 'Group accounts that share the work (your team’s subscriptions, for example) and use the pool as the target of a combo.',
    semContas: 'Connect a provider first: a pool is made of accounts.',
  },

  novo: 'New pool',

  cartao: {
    estrategia: 'Strategy',
    saude: 'Health',
    usadoPor: 'Used by',
    comAfinidade: 'with session affinity',
    atendendo: (atendendo, total) => `${atendendo} of ${total} ${total === 1 ? 'account serving' : 'accounts serving'}`,
    semUso: 'No combo, virtual model or key yet',
    contasDoPool: 'Accounts in the pool',
    daCota: (percentual) => `${percentual} of quota`,
    acoes: (nome) => `Actions for pool ${nome}`,
    editar: 'Edit pool',
    excluir: 'Delete pool',
  },

  dialogo: {
    tituloNovo: 'New account pool',
    tituloEditar: (nome) => `Edit ${nome}`,
    texto: 'Group accounts from any provider. The pool becomes a single target for combos, virtual models and key scopes.',
    nomeExemplo: 'Team Claude',
    estrategia: 'Strategy inside the pool',
    descricaoExemplo: 'What this pool is for',
    afinidade: 'Session affinity',
    afinidadeDica: 'A session stays on the same account of the pool while it is healthy (makes the most of the prompt cache).',
    contas: 'Accounts',
    semContas: 'No account connected. Connect a provider before building a pool.',
    salvar: 'Save pool',
    criar: 'Create pool',
  },

  gravacao: {
    criado: 'Pool created',
    salvo: 'Pool saved',
    falhou: 'Could not save the pool',
    resumo: (nome, contas) => `“${nome}” has ${contas}. Use it as the target of a combo stage or in a key’s scope; whoever joins or leaves it counts from the next request on.`,
  },

  exclusao: {
    emUso: 'This pool is in use',
    tireAntes: (usos) => `Take the pool out of ${usos} before deleting it. That way no route is left pointing at nothing.`,
    uso: {
      combo: (nome) => `combo ${nome}`,
      virtual: (nome) => `virtual model ${nome}`,
      chave: (nome) => `key ${nome}`,
    },
    pergunta: (nome) => `Delete the pool “${nome}”?`,
    consequencia: 'The accounts stay connected; only the grouping goes away.',
    excluido: (nome) => `Pool ${nome} deleted`,
  },
} satisfies TextosDosPools;
