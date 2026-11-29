// Tela de Regras (`src/app/(painel)/regras/`): a fila de regras, o cartão de cada uma e o editor de condições e ação. O
// cabeçalho da tela mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`. O texto de cada campo, operador e ação
// da regra (a forma que o motor entende) ainda mora em `src/lib/regras-texto.ts`.
import type { Par } from './comum';

export const regras = {
  testarNoSimulador: 'Testar no simulador',
  nova: 'Nova regra',

  vazio: {
    titulo: 'Nenhuma regra ainda',
    texto: 'Sem regra, cada pedido vai direto para o combo, modelo ou provedor que ele chama. Uma regra muda isso por cliente, tamanho, horário ou chave.',
  },

  /** As palavras que ligam a regra: SE condição E condição ENTÃO ação. */
  logica: { se: 'SE', e: 'E', entao: 'ENTÃO' },

  cartao: {
    ordem: (n: number) => `Ordem ${n}`,
    foraDaForma: 'fora da forma: não vale',
    desligada: 'desligada',
    vez: ['vez', 'vezes'] as Par,
    /** `vezes` já vem contado: "3 vezes". */
    vezesEm24h: (vezes: string) => `${vezes} em 24 h`,
    ativa: 'Regra ativa',
    subir: 'Subir',
    descer: 'Descer',
    ligada: 'Regra ligada',
    desligadaAviso: 'Regra desligada',
    excluirPergunta: 'Excluir a regra?',
    excluirConsequencia: (nome: string) => `“${nome}” deixa de valer na próxima requisição.`,
    excluirBotao: 'Excluir regra',
    excluida: 'Regra excluída',
  },

  editor: {
    tituloNova: 'Nova regra',
    tituloEditar: 'Editar regra',
    texto: 'Todas as condições precisam valer. A ação roda antes do combo e entra no rastro da requisição.',
    nomeExemplo: 'O que esta regra faz, em uma frase',
    condicoes: 'Condições (todas precisam valer)',
    campo: 'Campo',
    operador: 'Operador',
    removerCondicao: 'Remover condição',
    adicionarCondicao: 'Adicionar condição',
    nota: 'Por que existe (opcional)',
    salvar: 'Salvar regra',
    criar: 'Criar regra',
  },

  /** O valor de cada tipo de condição. */
  valor: {
    rotulo: 'Valor da condição',
    clienteExemplo: 'claude-cli',
    modeloExemplo: 'claude-*',
    escolhaARota: 'Escolha a rota',
    percentual: 'Percentual do orçamento',
    tokens: 'Tokens',
    sim: 'sim',
    nao: 'não',
    das: 'Das',
    ate: 'Até',
    entreAs: 'às',
    diasDaSemana: 'Dias da semana',
    chaves: 'Chaves',
    chavesDaCondicao: 'Chaves da condição',
  },

  acao: {
    rotulo: 'Ação',
    route: 'A primeira regra de rota que valer manda; as seguintes são ignoradas.',
    filter: 'Filtros se somam: candidatas sem o exigido saem, com o motivo no rastro.',
    prefer: 'Só reordena: as outras contas continuam como reserva.',
    paraOnde: 'Para onde',
    paraOndeDica: 'Combo, modelo virtual, prefixo/modelo ou modelo.',
    quaisContas: 'Quais contas',
    quaisContasExemplo: 'principal, tag:barato',
    quaisContasDica: 'Separadas por vírgula: apelido, cc@apelido ou tag:etiqueta.',
    exigir: 'O que exigir',
    contextoMinimo: 'Contexto mínimo',
    contexto: { nenhum: 'sem contexto mínimo', pedido: 'contexto que caiba o pedido', numero: 'contexto de pelo menos…' },
    tokensDeContexto: 'Tokens de contexto',
  },

  gravacao: {
    naoFoiPossivel: 'Não foi possível salvar a regra',
    criada: 'Regra criada',
    salva: 'Regra salva',
    resumo: (nome: string) => `“${nome}” vale a partir da próxima requisição. Teste no Simulador para ver o rastro com ela.`,
  },
};

export type TextosDasRegras = typeof regras;
