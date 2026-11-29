import type { TextosDasVozes } from '../pt/vozes';

export const vozes = {
  cartao: {
    titulo: 'Voices',
    descricao: 'The account’s voices on ElevenLabs. The id goes in `voice` on `/v1/audio/speech`, or in the native API path.',
    conta: 'Account',
  },

  plural: {
    voz: ['voice', 'voices'],
    audio: ['audio file', 'audio files'],
  },

  tipo: {
    premade: 'ElevenLabs premade',
    cloned: 'cloned',
    generated: 'created from a description',
    professional: 'professional clone',
    library: 'from the library',
    famous: 'from the library',
    high_quality: 'from the library',
  },

  nomeDaVoz: 'Voice name',
  copiarIdDaVoz: 'Copy the voice id',
  idVaiEm: 'The id goes in `voice`:',

  lista: {
    ver: 'View voices',
    titulo: (conta) => (conta === null ? 'Voices' : `Voices for ${conta}`),
    texto: 'Listen to the preview, copy the id to use in voice and delete the ones that are yours. The premade ones belong to ElevenLabs.',
    buscar: 'Search voices',
    exemploDeBusca: 'name, id or language',
    renovar: 'Ask ElevenLabs for the voices again',
    carregando: 'Asking ElevenLabs for the voices…',
    falhou: 'Could not list the voices',
    resumo: (contadas, proprias) => `${contadas}${proprias ? `, ${proprias} of them yours` : ''}.`,
    semPrevia: 'no preview',
    copiarId: (nome) => `Copy the id of ${nome}`,
    previaDe: (nome) => `Preview of ${nome}`,
    nenhuma: 'No voices found',
    nenhumaComBusca: 'No voice with that name, id or language.',
    nenhumaNaConta: 'This account has no voices yet.',
    rodapeDeQuemEdita: 'Deleting only works on your own voices, and it cannot be undone.',
    rodapeDeQuemLe: 'Deleting a voice requires the role of someone who edits routing.',
  },

  apagar: {
    botao: (nome) => `Delete ${nome}`,
    dica: 'Delete this voice',
    pergunta: (nome) => `Delete ${nome}?`,
    consequencia: (conta, id) => `The voice leaves account ${conta} on ElevenLabs and there is no undo: anything using the id ${id} will start failing.`,
    confirmar: 'Delete voice',
    falhou: 'Could not delete',
    apagada: 'Voice deleted',
    saiu: (nome, conta) => `${nome} left account ${conta} on ElevenLabs.`,
  },

  criar: {
    botao: 'Create from description',
    falhou: 'Could not generate',
    criada: 'Voice created',
    entrou: (conta) => `joined account ${conta}.`,

    descrever: {
      titulo: 'Create a voice from a description',
      texto: 'Describe the voice and ElevenLabs generates up to 3 previews to listen to. Nothing is saved until you pick one.',
      descricao: 'Voice description',
      exemploDeDescricao: 'E.g. 30-year-old woman, calm and welcoming voice, São Paulo accent, slow pace',
      dicaDaDescricao: (min, max) => `Age, tone, accent and pace. From ${min} to ${max} characters.`,
      textoDasPrevias: 'Preview text',
      dicaDoTexto: (min, max) => `Left blank, ElevenLabs writes one. If you write one, from ${min} to ${max} characters. Generating spends the account’s credits.`,
      gerar: 'Generate previews',
      gerando: 'Generating…',
    },

    escolher: {
      titulo: 'Pick a preview',
      texto: 'Listen to the previews and save the one you like best. The ones you do not save are discarded.',
      previas: 'Previews',
      previaEscolhida: 'Selected preview',
      previa: (n) => `Preview ${n}`,
      duracao: (segundos) => `${segundos} s`,
      textoUsado: (texto) => `Preview text: “${texto}”`,
      mudar: 'Change the description',
      salvar: 'Save voice',
    },
  },

  clonar: {
    botao: 'Clone voice',
    titulo: 'Clone voice',
    texto: 'Audio samples of a person become a voice on the account at ElevenLabs. The audio goes straight there; the router stores nothing.',
    amostras: 'Audio samples',
    escolhidas: (audios, tamanho) => `${audios}, ${tamanho}.`,
    dica: (arquivos, tamanho) => `1 to 2 minutes of clean speech is enough: a single voice, no music or echo. Up to ${arquivos} files and ${tamanho} combined.`,
    exemploDeDescricao: 'E.g. male voice, deep, for narration',
    removerRuido: 'Remove background noise from the samples',
    autorizacao: 'Voice owner’s authorization',
    autorizado: 'I have permission from the owner of this voice to clone it',
    clonando: 'Cloning…',
    falhou: 'Could not clone',
    clonada: 'Voice cloned',
    entrou: 'joined the account.',
    verificar: 'ElevenLabs asks you to verify the voice on its site before the first use.',
    demais: 'Too many samples',
    limite: (arquivos, tamanho, escolhidos, escolhido) => `Up to ${arquivos} audio files and ${tamanho} combined. You picked ${escolhidos}, ${escolhido}.`,
    semResposta: {
      titulo: 'No response from the server',
      mensagem: 'Check your connection and try again.',
    },
  },
} satisfies TextosDasVozes;
