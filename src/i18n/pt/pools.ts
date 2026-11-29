// Tela de Pools (`src/app/(painel)/pools/`): o aviso fixo, o cartão de cada pool, o modal de criar e editar e a
// exclusão. O cabeçalho da tela mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`.
export const pools = {
  explicacao: {
    titulo: 'Pool × combo',
    texto: 'O pool responde “quais contas”. O combo responde “qual modelo, em que ordem, e quando desistir”. Um estágio de combo pode mirar um pool inteiro, contas escolhidas ou um provedor.',
  },

  vazio: {
    titulo: 'Nenhum pool ainda',
    comContas: 'Junte contas que dividem o trabalho (por exemplo, as assinaturas do time) e use o pool como alvo de um combo.',
    semContas: 'Conecte um provedor primeiro: um pool é feito de contas.',
  },

  novo: 'Novo pool',

  cartao: {
    estrategia: 'Estratégia',
    saude: 'Saúde',
    usadoPor: 'Usado por',
    comAfinidade: 'com afinidade de sessão',
    /** "2 de 3 contas atendendo". */
    atendendo: (atendendo: number, total: number) => `${atendendo} de ${total} ${total === 1 ? 'conta atendendo' : 'contas atendendo'}`,
    semUso: 'Nenhum combo, modelo virtual ou chave ainda',
    contasDoPool: 'Contas do pool',
    daCota: (percentual: string) => `${percentual} da cota`,
    acoes: (nome: string) => `Ações do pool ${nome}`,
    editar: 'Editar pool',
    excluir: 'Excluir pool',
  },

  dialogo: {
    tituloNovo: 'Novo pool de contas',
    tituloEditar: (nome: string) => `Editar ${nome}`,
    texto: 'Junte contas de qualquer provedor. O pool vira um alvo único para combos, modelos virtuais e escopos de chave.',
    nomeExemplo: 'Claude do time',
    estrategia: 'Estratégia dentro do pool',
    descricaoExemplo: 'Para que serve este pool',
    afinidade: 'Afinidade de sessão',
    afinidadeDica: 'Uma sessão fica na mesma conta do pool enquanto ela estiver saudável (aproveita o cache de prompt).',
    contas: 'Contas',
    semContas: 'Nenhuma conta conectada. Conecte um provedor antes de montar um pool.',
    salvar: 'Salvar pool',
    criar: 'Criar pool',
  },

  gravacao: {
    criado: 'Pool criado',
    salvo: 'Pool salvo',
    falhou: 'Não foi possível salvar o pool',
    /** `contas` já vem contado e no plural certo: "3 contas". */
    resumo: (nome: string, contas: string) => `“${nome}” tem ${contas}. Use-o como alvo de um estágio de combo ou no escopo de uma chave; quem entra ou sai dele vale na próxima requisição.`,
  },

  exclusao: {
    emUso: 'Este pool está em uso',
    /** `usos` é a lista de quem usa, já por extenso: "combo dev-pesado, chave CI". */
    tireAntes: (usos: string) => `Tire o pool de ${usos} antes de excluir. Assim nenhuma rota fica apontando para o vazio.`,
    uso: {
      combo: (nome: string) => `combo ${nome}`,
      virtual: (nome: string) => `modelo virtual ${nome}`,
      chave: (nome: string) => `chave ${nome}`,
    },
    pergunta: (nome: string) => `Excluir o pool “${nome}”?`,
    consequencia: 'As contas continuam conectadas; só o agrupamento some.',
    excluido: (nome: string) => `Pool ${nome} excluído`,
  },
};

export type TextosDosPools = typeof pools;
