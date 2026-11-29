// Cartão "Vozes" do ElevenLabs na página do provedor (`src/app/(painel)/provedores/[id]/vozes.tsx`): a lista com a
// prévia, apagar, criar por descrição e clonar. Os botões de sempre (Fechar, Cancelar, Salvando…) moram em `comum.ts`.
import type { Par } from './comum';

export const vozes = {
  cartao: {
    titulo: 'Vozes',
    descricao: 'As vozes da conta no ElevenLabs. O id vai em `voice` no `/v1/audio/speech`, ou no caminho da API nativa.',
    conta: 'Conta',
  },

  plural: {
    voz: ['voz', 'vozes'] as Par,
    audio: ['áudio', 'áudios'] as Par,
  },

  /** Como cada tipo de voz se lê. A chave é o que o ElevenLabs manda em `category`. */
  tipo: {
    premade: 'pronta do ElevenLabs',
    cloned: 'clonada',
    generated: 'criada por descrição',
    professional: 'clonagem profissional',
    library: 'da biblioteca',
    famous: 'da biblioteca',
    high_quality: 'da biblioteca',
  },

  /** Os pedaços que se repetem entre criar, clonar e a lista. */
  nomeDaVoz: 'Nome da voz',
  copiarIdDaVoz: 'Copiar o id da voz',
  /** Vem antes do botão de copiar, no aviso de voz criada ou clonada. */
  idVaiEm: 'O id vai em `voice`:',

  lista: {
    ver: 'Ver vozes',
    /** `conta` é a referência da conta; antes de a lista chegar, só o nome do modal. */
    titulo: (conta: string | null) => (conta === null ? 'Vozes' : `Vozes de ${conta}`),
    texto: 'Ouça a prévia, copie o id para usar em voice e apague as que são suas. As prontas são do ElevenLabs.',
    buscar: 'Buscar voz',
    exemploDeBusca: 'nome, id ou idioma',
    renovar: 'Perguntar as vozes ao ElevenLabs de novo',
    carregando: 'Perguntando as vozes ao ElevenLabs…',
    falhou: 'Não foi possível listar as vozes',
    /** `contadas` já vem contado e no plural certo ("3 vozes"); `proprias` é quantas são da conta. */
    resumo: (contadas: string, proprias: number) => `${contadas}${proprias ? `, ${proprias === 1 ? '1 sua' : `${proprias} suas`}` : ''}.`,
    semPrevia: 'sem prévia',
    copiarId: (nome: string) => `Copiar o id de ${nome}`,
    previaDe: (nome: string) => `Prévia de ${nome}`,
    nenhuma: 'Nenhuma voz encontrada',
    nenhumaComBusca: 'Nenhuma voz com esse nome, id ou idioma.',
    nenhumaNaConta: 'Esta conta ainda não tem vozes.',
    rodapeDeQuemEdita: 'Apagar só vale para as vozes suas, e não tem volta.',
    rodapeDeQuemLe: 'Apagar voz pede o papel de quem edita o roteamento.',
  },

  apagar: {
    botao: (nome: string) => `Apagar ${nome}`,
    dica: 'Apagar esta voz',
    pergunta: (nome: string) => `Apagar ${nome}?`,
    consequencia: (conta: string, id: string) => `A voz sai da conta ${conta} no ElevenLabs e não tem volta: o que usa o id ${id} passa a falhar.`,
    confirmar: 'Apagar voz',
    falhou: 'Não foi possível apagar',
    apagada: 'Voz apagada',
    saiu: (nome: string, conta: string) => `${nome} saiu da conta ${conta} no ElevenLabs.`,
  },

  criar: {
    botao: 'Criar por descrição',
    falhou: 'Não foi possível gerar',
    criada: 'Voz criada',
    /** Vem depois do nome da voz, que a tela põe em destaque. */
    entrou: (conta: string) => `entrou na conta ${conta}.`,

    descrever: {
      titulo: 'Criar voz por descrição',
      texto: 'Descreva a voz e o ElevenLabs gera até 3 prévias para ouvir. Nada fica salvo até você escolher uma.',
      descricao: 'Descrição da voz',
      exemploDeDescricao: 'Ex.: mulher de 30 anos, voz calma e acolhedora, sotaque paulista, fala pausada',
      dicaDaDescricao: (min: number, max: number) => `Idade, tom, sotaque e ritmo. De ${min} a ${max} caracteres.`,
      textoDasPrevias: 'Texto das prévias',
      dicaDoTexto: (min: number, max: number) => `Em branco, o ElevenLabs escreve um. Se escrever, de ${min} a ${max} caracteres. Gerar gasta créditos da conta.`,
      gerar: 'Gerar prévias',
      gerando: 'Gerando…',
    },

    escolher: {
      titulo: 'Escolha uma prévia',
      texto: 'Ouça as prévias e salve a que ficou melhor. As que não forem salvas somem.',
      previas: 'Prévias',
      previaEscolhida: 'Prévia escolhida',
      previa: (n: number) => `Prévia ${n}`,
      duracao: (segundos: string) => `${segundos} s`,
      textoUsado: (texto: string) => `Texto das prévias: “${texto}”`,
      mudar: 'Mudar a descrição',
      salvar: 'Salvar voz',
    },
  },

  clonar: {
    botao: 'Clonar voz',
    titulo: 'Clonar voz',
    texto: 'Amostras de áudio de uma pessoa viram uma voz da conta no ElevenLabs. O áudio vai direto para lá; o roteador não guarda nada.',
    amostras: 'Amostras de áudio',
    /** O que sobe com as amostras já escolhidas: "2 áudios, 3,4 MB". */
    escolhidas: (audios: string, tamanho: string) => `${audios}, ${tamanho}.`,
    dica: (arquivos: number, tamanho: string) => `De 1 a 2 minutos de fala limpa bastam: uma voz só, sem música nem eco. Até ${arquivos} arquivos e ${tamanho} juntos.`,
    exemploDeDescricao: 'Ex.: voz masculina, grave, para narração',
    removerRuido: 'Remover o ruído de fundo das amostras',
    autorizacao: 'Autorização do dono da voz',
    autorizado: 'Tenho autorização de quem é dono desta voz para cloná-la',
    clonando: 'Clonando…',
    falhou: 'Não foi possível clonar',
    clonada: 'Voz clonada',
    /** Sem a conta no texto: o aviso de clonagem não a repete. */
    entrou: 'entrou na conta.',
    verificar: 'O ElevenLabs pede a verificação da voz no site dele antes do primeiro uso.',
    demais: 'Amostras demais',
    /** `escolhidos` já vem contado ("3 áudios"); `limite` e `escolhido` são os tamanhos em MB. */
    limite: (arquivos: number, tamanho: string, escolhidos: string, escolhido: string) => `São até ${arquivos} áudios e ${tamanho} juntos. Você escolheu ${escolhidos}, ${escolhido}.`,
    /** Quando o pedido nem chega ao servidor da clonagem (a rota de envio responde fora das ações). */
    semResposta: {
      titulo: 'Sem resposta do servidor',
      mensagem: 'Confira a conexão e tente de novo.',
    },
  },
};

export type TextosDasVozes = typeof vozes;
