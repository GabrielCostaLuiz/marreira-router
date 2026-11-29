// Tela de Segurança da conta (`src/app/(painel)/seguranca/`): a verificação em duas etapas, as chaves de acesso, o modal
// que pede a senha e o que cada ação responde. O cabeçalho mora em `cabecalhos.ts`; os botões de sempre, em `comum.ts`.
export const seguranca = {
  duasEtapas: {
    titulo: 'Verificação em duas etapas',
    ligadaTexto: 'Ligada: depois da senha, o painel pede o código do app autenticador ou um código de recuperação.',
    desligadaTexto: 'Desligada: hoje a senha sozinha abre o painel. Ligue para pedir também o código do app.',
    ligada: 'Ligada',
    desligada: 'Desligada',
    novosCodigos: 'Gerar novos códigos de recuperação',
    desligar: 'Desligar',
    ligar: 'Ligar',
  },

  chaves: {
    titulo: 'Chaves de acesso',
    texto: 'Biometria ou chave física (passkey): entra sem senha e sem código, e não pode ser roubada por um site falso.',
    semNome: 'Sem nome',
    cadastradaEm: (data: string) => `Cadastrada em ${data}`,
    dataDesconhecida: 'Data de cadastro desconhecida',
    sincronizada: 'sincronizada na nuvem do aparelho',
    soNesteAparelho: 'só neste aparelho',
    nenhuma: 'Nenhuma chave cadastrada.',
    nomeDaChave: 'Nome da chave (opcional)',
    exemplo: 'Ex.: notebook, celular',
    cadastrar: 'Cadastrar chave de acesso',
  },

  dialogo: {
    ligar: 'Ligar a verificação em duas etapas',
    desligar: 'Desligar a verificação em duas etapas',
    novosCodigos: 'Gerar novos códigos de recuperação',
    codigos: 'Guarde os códigos de recuperação',
    app: 'App autenticador',
    remover: 'Remover a chave de acesso?',
    suaSenha: 'Sua senha',
    senhaDica: 'Para mexer na verificação em duas etapas, confirme que é você.',
    conferindo: 'Conferindo…',
    continuar: 'Continuar',
    configurarApp: 'Configurar o app autenticador',
    concluir: 'Concluir',
    ativar: 'Ativar',
    removerTexto: (nome: string) => `“${nome}” deixa de entrar nesta conta. Dá para cadastrar de novo depois, no mesmo aparelho.`,
  },

  ligar: {
    naoFoi: 'Não foi possível ligar',
  },

  desligar: {
    naoFoi: 'Não foi possível desligar',
    desligada: 'Verificação em duas etapas desligada',
    desligadaTexto: 'A entrada passa a pedir só a senha (ou a chave de acesso). Ligue de novo quando puder.',
  },

  novosCodigos: {
    naoFoi: 'Não foi possível gerar os códigos',
    gerados: 'Códigos novos gerados',
    geradosTexto: 'Os códigos anteriores deixaram de valer.',
  },

  codigo: {
    incorreto: 'Código incorreto',
    incorretoTexto: 'Confira o relógio do celular: o código muda a cada 30 segundos.',
    ligada: 'Verificação em duas etapas ligada',
    ligadaTexto: 'A partir da próxima entrada, o painel pede o código do app depois da senha.',
  },

  cadastro: {
    naoFoi: 'Não foi possível cadastrar a chave',
    naoFoiTexto: 'O navegador não conseguiu criar a chave de acesso. Em desenvolvimento, use http://localhost (não 127.0.0.1).',
    cadastrada: 'Chave de acesso cadastrada',
    cadastradaTexto: 'Na próxima entrada, use “Entrar com chave de acesso”: ela pula a senha e o código.',
  },

  remocao: {
    removida: 'Chave de acesso removida',
    removidaTexto: (nome: string) => `“${nome}” não entra mais nesta conta.`,
  },

  /** O que a tela diz de cada erro do better-auth, escolhido pelo `error.code` dele (o `message` vem em inglês). */
  erros: {
    senhaIncorreta: 'Senha incorreta.',
    confiraASenha: 'Confira a senha e tente de novo.',
    chaveNaoEncontrada: 'Essa chave de acesso não foi encontrada. Atualize a página e confira a lista.',
    tenteDeNovo: 'Tente de novo.',
  },
};

export type TextosDaSeguranca = typeof seguranca;
