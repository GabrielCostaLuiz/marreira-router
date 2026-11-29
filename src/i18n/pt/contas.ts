// Cartão de contas da página de um provedor (`src/app/(painel)/provedores/[id]/contas.tsx`): a tabela, o menu de cada
// linha, o resultado do teste e os modais de editar, trocar a credencial, entrar de novo e remover. Os botões de sempre
// (Fechar, Cancelar, Salvando…, Editar) moram em `comum.ts`. Trecho entre crases sai como <code> (`rico()`).
import type { Par } from './comum';

export const contas = {
  tabela: {
    conta: 'Conta',
    planoEEstado: 'Plano e estado',
    cotas: 'Cotas',
    prioridade: 'Prioridade',
    latencia: 'Latência',
    ultimas24h: '24 h',
    ultimoUso: 'Último uso',
    semJanela: 'Sem janela',
    /** `quando` já vem escrito pelo formato: "em 5 min". */
    tokenRenova: (quando: string) => `token renova ${quando}`,
    peso: (peso: number) => `peso ${peso}%`,
    p95: (valor: string) => `p95 ${valor}`,
    tokens: (quantos: string) => `${quantos} tokens`,
    subirPrioridade: (ref: string) => `Subir a prioridade de ${ref}`,
    descerPrioridade: (ref: string) => `Descer a prioridade de ${ref}`,
    acoesDaConta: (ref: string) => `Ações da conta ${ref}`,
  },

  /** A janela de cota de uma conta, no medidor e na resposta do teste. Os números chegam formatados. */
  cota: {
    usado: (percentual: string) => `${percentual} usado`,
    detalhe: (usado: string, total: string) => `${usado} de ${total}`,
    renova: (quando: string) => `renova ${quando}`,
  },

  /** O menu "…" de cada linha e o aviso leve de cada ação de um toque. */
  acoes: {
    retomar: 'Retomar',
    tirarDaEspera: 'Tirar da espera',
    fecharCircuito: 'Fechar circuito',
    testar: 'Testar conta',
    pausar: 'Pausar',
    entrarDeNovo: 'Entrar de novo',
    remover: 'Remover conta',
    naoDeuCerto: 'Não deu certo',
    deVoltaARota: (ref: string) => `${ref} de volta à rota`,
    pausada: (ref: string) => `${ref} pausada: saiu da rota agora`,
    subiu: (ref: string) => `${ref} subiu na prioridade`,
    desceu: (ref: string) => `${ref} desceu na prioridade`,
  },

  testar: {
    testando: (ref: string) => `Testando ${ref}…`,
    naoFoiPossivel: 'Não foi possível testar',
    respondeu: (ref: string) => `${ref} respondeu`,
    naoRespondeu: (ref: string) => `${ref} não respondeu`,
    /** Provedor de fala (ElevenLabs): o teste é a lista de vozes, sem gastar crédito. */
    vozes: {
      /** `vozes` já vem contado ("3 vozes disponíveis"), ou null quando a lista não veio. */
      aceita: (latencia: string, vozes: string | null) => `A chave foi aceita em ${latencia}, sem gastar crédito${vozes ? `: ${vozes}` : ''}. Se a conta estava em espera ou com erro, voltou para a rota.`,
      disponiveis: ['voz disponível', 'vozes disponíveis'] as Par,
      /** O motivo da recusa vem do provedor e fica entre as duas partes. */
      semListaAntes: 'A lista de vozes não veio: ',
      semListaDepois: '. Sem ela, o id da voz (copiado no site do ElevenLabs) vai direto em `voice`, e a fala depende só da permissão de fala da mesma chave.',
      usoDoId: (modelo: string) => `Em \`/v1/audio/speech\`, o id vai em \`voice\` (modelo \`${modelo}\`).`,
      maisVozes: (quantas: string) => `E mais ${quantas}.`,
    },
    respondeuCom: (latencia: string, modelo: string) => `Respondeu em ${latencia} com \`${modelo}\`. Se estava em espera ou com erro, voltou para a rota.`,
    semJanelaDeCota: 'O provedor não informou nenhuma janela de cota.',
    falha: {
      semResposta: 'sem resposta',
      pedeLogin: 'O provedor recusou a credencial: a conta saiu da rota até alguém entrar de novo nela.',
      /** `quando` já vem escrito pelo formato: "em 5 min". */
      soOModelo: (modelo: string, quando: string) => `O ${modelo} ficou em espera nesta conta e volta a ser tentado ${quando}; os outros modelos dela seguem servindo.`,
      contaEmEspera: (quando: string) => `A conta ficou em espera e volta a ser tentada ${quando}.`,
      registrada: 'A falha foi registrada na conta.',
    },
  },

  remocao: {
    titulo: (ref: string) => `Remover ${ref}?`,
    mensagem: 'A credencial sai do cofre e a conta deixa de atender agora. Chaves, pools e combos que a citam pelo nome deixam de citá-la. Não dá para desfazer: para voltar, conecte de novo.',
    pools: ['pool', 'pools'] as Par,
    combosOuVirtuais: ['combo ou modelo virtual', 'combos ou modelos virtuais'] as Par,
    /** Junta os itens já contados: "1 chave", "1 chave e 2 pools", "1 chave, 2 pools e 3 combos". */
    lista: (itens: string[]) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1] ?? ''}`),
    removida: 'Conta removida',
    /** `onde` é a lista de quem citava a conta, ou null quando ninguém a citava. */
    resultado: (ref: string, onde: string | null) => `\`${ref}\` saiu do cofre e da rota. ${onde ? `Também saiu de ${onde} que a citavam.` : 'Nenhuma chave, pool ou combo a citava pelo nome.'}`,
  },

  edicao: {
    titulo: (ref: string) => `Editar \`${ref}\``,
    texto: 'O apelido não muda: é o nome que chaves, pools e seletores usam.',
    nomeDeExibicao: 'Nome de exibição',
    etiquetas: 'Etiquetas',
    etiquetasDica: 'Separadas por vírgula. Chave “por etiqueta” alcança quem tiver a etiqueta: `@tag:time`.',
    peso: 'Peso (%)',
    pesoDica: 'Só vale no rodízio ponderado.',
    teto: 'Teto por mês (US$)',
    semTeto: 'Sem teto',
    salvar: 'Salvar conta',
    salva: 'Conta salva',
    atualizada: (ref: string) => `\`${ref}\` foi atualizada. Etiquetas e peso valem na próxima requisição.`,
  },

  credencial: {
    tituloChave: (ref: string) => `Trocar chave de \`${ref}\``,
    tituloEndereco: (ref: string) => `Trocar endereço de \`${ref}\``,
    textoChave: 'A chave nova substitui a atual no cofre. A tela nunca mostra nenhuma das duas.',
    textoEndereco: 'O roteador passa a chamar o servidor novo na próxima requisição.',
    enderecoDoServidor: 'Endereço do servidor',
    chaveNova: 'Chave nova',
    chaveExemplo: 'sk-…',
    /** `identificacao` é o resumo da credencial de hoje (final da chave ou endereço), ou null quando não há. */
    atual: (identificacao: string | null) => `Atual: ${identificacao ?? 'sem credencial'}.`,
    trocarChave: 'Trocar chave',
    trocarEndereco: 'Trocar endereço',
    trocando: 'Trocando…',
    falhou: 'Não foi possível trocar',
    chaveTrocada: 'Chave trocada',
    enderecoTrocado: 'Endereço trocado',
    voltou: (ref: string) => `\`${ref}\` volta para a rota com a credencial nova. A anterior saiu do cofre.`,
  },

  login: {
    titulo: (ref: string) => `Entrar de novo em \`${ref}\``,
    texto: 'Para quando a sessão venceu ou o provedor pediu login de novo.',
    renovado: 'Login renovado',
    voltou: (ref: string) => `\`${ref}\` volta para a rota com o token novo. O anterior saiu do cofre.`,
  },
};

export type TextosDasContas = typeof contas;
