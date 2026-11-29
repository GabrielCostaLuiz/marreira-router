import type { TextosDasRegras } from '../pt/regras';

export const regras = {
  testarNoSimulador: 'Test in the simulator',
  nova: 'New rule',

  vazio: {
    titulo: 'No rules yet',
    texto: 'Without a rule, each request goes straight to the combo, model or provider it calls. A rule changes that by client, size, time of day or key.',
  },

  logica: { se: 'IF', e: 'AND', entao: 'THEN' },

  cartao: {
    ordem: (n) => `Order ${n}`,
    foraDaForma: 'malformed: does not apply',
    desligada: 'off',
    vez: ['time', 'times'],
    vezesEm24h: (vezes) => `${vezes} in 24 h`,
    ativa: 'Rule active',
    subir: 'Move up',
    descer: 'Move down',
    ligada: 'Rule turned on',
    desligadaAviso: 'Rule turned off',
    excluirPergunta: 'Delete the rule?',
    excluirConsequencia: (nome) => `“${nome}” stops applying from the next request.`,
    excluirBotao: 'Delete rule',
    excluida: 'Rule deleted',
  },

  editor: {
    tituloNova: 'New rule',
    tituloEditar: 'Edit rule',
    texto: 'All conditions must hold. The action runs before the combo and goes into the request trace.',
    nomeExemplo: 'What this rule does, in one sentence',
    condicoes: 'Conditions (all must hold)',
    campo: 'Field',
    operador: 'Operator',
    removerCondicao: 'Remove condition',
    adicionarCondicao: 'Add condition',
    nota: 'Why it exists (optional)',
    salvar: 'Save rule',
    criar: 'Create rule',
  },

  valor: {
    rotulo: 'Condition value',
    clienteExemplo: 'claude-cli',
    modeloExemplo: 'claude-*',
    escolhaARota: 'Choose the endpoint',
    percentual: 'Budget percentage',
    tokens: 'Tokens',
    sim: 'yes',
    nao: 'no',
    das: 'From',
    ate: 'Until',
    entreAs: 'to',
    diasDaSemana: 'Days of the week',
    chaves: 'Keys',
    chavesDaCondicao: 'Condition keys',
  },

  acao: {
    rotulo: 'Action',
    route: 'The first route-changing rule that matches wins; the next ones are ignored.',
    filter: 'Filters add up: candidates without what is required drop out, with the reason in the trace.',
    prefer: 'Only reorders: the other accounts stay as backup.',
    paraOnde: 'Send to',
    paraOndeDica: 'Combo, virtual model, prefix/model or model.',
    quaisContas: 'Which accounts',
    quaisContasExemplo: 'main, tag:cheap',
    quaisContasDica: 'Comma-separated: alias, cc@alias or tag:name.',
    exigir: 'What to require',
    contextoMinimo: 'Minimum context',
    contexto: { nenhum: 'no minimum context', pedido: 'context that fits the request', numero: 'context of at least…' },
    tokensDeContexto: 'Context tokens',
  },

  gravacao: {
    naoFoiPossivel: 'Could not save the rule',
    criada: 'Rule created',
    salva: 'Rule saved',
    resumo: (nome) => `“${nome}” applies from the next request. Test it in the Simulator to see the trace with it.`,
  },
} satisfies TextosDasRegras;
