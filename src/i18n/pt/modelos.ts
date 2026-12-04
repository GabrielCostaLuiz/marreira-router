// Tela de Modelos (`src/app/(painel)/modelos/`): as duas abas (Catálogo e Modelos virtuais), o modal de editar um modelo
// do catálogo, o editor de modelo virtual e os esqueletos. O cabeçalho da tela mora em `cabecalhos.ts`; os botões e
// campos de sempre, em `comum.ts`.
import type { Par } from './comum';

export const modelos = {
  /** O botão do cabeçalho que abre a busca de modelos nos provedores. */
  buscar: 'Buscar nos provedores',

  abas: {
    rotulo: 'Seções de modelos',
    catalogo: 'Catálogo',
    virtuais: 'Modelos virtuais',
  },

  catalogo: {
    colunas: {
      modelo: 'Modelo',
      familia: 'Família',
      contexto: 'Contexto',
      entrada: 'Entrada / 1M',
      saida: 'Saída / 1M',
      capacidades: 'Capacidades',
      servidoPor: 'Servido por (contas e anexos)',
    },
    capacidade: { tools: 'Ferramentas', vision: 'Visão', reasoning: 'Raciocínio' },
    gratis: 'grátis',

    buscarModelo: 'Buscar modelo',
    familia: 'Família',
    todasAsFamilias: 'Todas as famílias',
    soComVisao: 'Só com imagem',
    legendaDosAnexos: 'Os ícones ao lado de cada provedor mostram o que ele recebe com aquele modelo: imagem, PDF e áudio. Sem ícone, só texto. O mesmo modelo pode mudar de um provedor para outro.',
    editar: (id: string) => `Editar ${id}`,

    semProvedor: 'nenhum provedor conectado',
    /** O texto de ajuda de cada provedor que serve o modelo: "OpenAI: 2 de 3 contas atendendo". */
    atendendo: (provedor: string, atendendo: number, total: number) => `${provedor}: ${atendendo} de ${total} contas atendendo`,

    nenhumEncontrado: { titulo: 'Nenhum modelo encontrado', texto: 'Tente outro nome ou limpe os filtros.' },
    vazio: { titulo: 'Catálogo vazio', texto: 'Conecte um provedor: os modelos dele entram aqui com o preço de referência do motor.' },

    semPrecoPar: ['modelo servido está', 'modelos servidos estão'] as Par,
    /** `contados` já vem com o número: "2 modelos servidos estão". Depois vem a lista dos ids. */
    foraDoCatalogo: (contados: string) => `${contados} fora do catálogo, sem preço conhecido:`,
    custoSemPreco: 'O custo deles aparece como “sem preço”.',
    tudoNoCatalogo: 'Todo modelo que os provedores servem está no catálogo.',
  },

  completar: {
    botao: 'Completar pelo motor',
    completando: 'Completando…',
    naoFoiPossivel: 'Não foi possível completar',
    entraram: ['modelo entrou', 'modelos entraram'] as Par,
    /** `contados` já vem com o número: "3 modelos entraram". */
    titulo: (contados: string) => `${contados} no catálogo`,
    jaCompleto: 'O catálogo já estava completo',
    /** `lista`: os ids dos modelos que entraram, separados por vírgula. */
    criados: (lista: string) => `Com o preço e o contexto de referência do motor: \`${lista}\`.`,
    continuam: ['modelo servido continua', 'modelos servidos continuam'] as Par,
    /** `contados` já vem com o número: "2 modelos servidos continuam". */
    faltamPreco: (contados: string) => `${contados} sem preço conhecido: o custo deles aparece como “sem preço”.`,
    tudoComPreco: 'Todo modelo servido tem preço.',
  },

  dialogo: {
    titulo: (id: string) => `Editar \`${id}\``,
    texto: 'Preço de referência por milhão de tokens: é a base do custo das contas por uso e do “equivalente por API” das assinaturas.',
    nomeDeExibicao: 'Nome de exibição',
    entrada: 'Entrada (US$ / 1M)',
    saida: 'Saída (US$ / 1M)',
    contexto: 'Contexto (tokens)',
    contextoDica: 'Pedido maior que isto pula a conta, com o motivo no rastro.',
    capacidades: 'Capacidades',
    visaoDica: 'Desmarcar a visão tira a imagem das rotas deste modelo. Marcar não faz um provedor que não a recebe passar a receber.',
    salvar: 'Salvar modelo',
    salvo: 'Modelo salvo',
    salvoTexto: (id: string) => `O preço e o contexto de \`${id}\` valem a partir da próxima requisição. O que já foi registrado não muda.`,
  },

  virtuais: {
    novo: 'Novo modelo virtual',
    vazio: {
      titulo: 'Nenhum modelo virtual ainda',
      texto: 'Crie um nome estável (mr/opus) para as suas ferramentas: trocar o que está por trás dele não exige reconfigurar nenhuma.',
    },

    cartao: {
      entrega: 'Entrega',
      entregaPadrao: 'o modelo de cada estágio do combo',
      alvos: 'Alvos',
      excluir: (id: string) => `Excluir ${id}`,
    },

    editor: {
      tituloNovo: 'Novo modelo virtual',
      tituloEditar: (id: string) => `Editar ${id}`,
      texto: 'Um nome estável que o cliente usa. Se amanhã você trocar de provedor, muda aqui, e nenhuma ferramenta precisa ser reconfigurada.',
      /** `renomeia`: o modelo virtual já existe (renomear leva junto quem o cita). */
      nomeDica: (renomeia: boolean) => `Comece com mr/ e use letras minúsculas, números, ponto ou hífen.${renomeia ? ' Renomear leva junto as chaves e regras que citam o nome.' : ''}`,
      modeloEntregue: 'Modelo entregue',
      modeloDeCadaEstagio: 'o de cada estágio do combo',
      modeloDica: 'O modelo pedido nos alvos que não são combo.',
      descricaoExemplo: 'Para que serve este nome',
      alvosEmOrdem: 'Alvos, em ordem de preferência',
      alvos: 'Alvos',
      subir: 'Subir',
      descer: 'Descer',
      tirar: 'Tirar alvo',
      nenhumAlvo: 'Nenhum alvo ainda. Se o primeiro falhar, o pedido segue para o próximo.',
      tipoDeAlvo: 'Tipo de alvo',
      alvo: 'Alvo',
      nadaDesteTipo: 'Nada deste tipo ainda',
      adicionar: 'Adicionar alvo',
      salvar: 'Salvar',
      criar: 'Criar modelo virtual',
    },

    alvo: {
      tipo: { combo: 'Combo', pool: 'Pool', provider: 'Provedor', accounts: 'Conta' },
      poolRemovido: 'pool removido',
      provedorTodas: (provedor: string) => `${provedor} (todas as contas)`,
      contaRemovida: 'conta removida',
      desligado: (id: string) => `${id} (desligado)`,
    },

    gravacao: {
      criado: 'Modelo virtual criado',
      salvo: 'Modelo virtual salvo',
      regra: ['regra', 'regras'] as Par,
      /** `propagou`: só na edição, quando o nome novo levou chaves e regras junto (já contadas: "2 chaves"). */
      mensagem: (id: string, propagou: { chaves: string; regras: string } | null) =>
        `Chame \`${id}\` no campo \`model\`. Ele aparece em \`/v1/models\` para as chaves que o liberam.${propagou ? ` O nome novo foi junto para ${propagou.chaves} e ${propagou.regras}.` : ''}`,
    },

    exclusao: {
      pergunta: (id: string) => `Excluir ${id}?`,
      texto: 'Quem chama este nome passa a receber 404, e ele sai da lista de modelos das chaves. Não dá para desfazer.',
      botao: 'Excluir modelo virtual',
      excluido: (id: string) => `${id} excluído`,
    },
  },
};

export type TextosDosModelos = typeof modelos;
