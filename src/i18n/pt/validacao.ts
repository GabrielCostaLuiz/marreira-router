// O que o servidor diz quando um dado do formulário não passa na validação (Zod). `regras` são as mensagens próprias dos
// esquemas (`regra('nomeDaChave')`, em `src/server/painel/validacao.ts`); `padrao`, as dos limites sem mensagem própria;
// `campos`, o nome de cada campo, que sai na frente ("estágio 2 › modelo: escolha o modelo do estágio").

type Faixa = { min: number; max: number };
type Teto = { max: number };
type Piso = { min: number };

export const validacao = {
  regras: {
    entre: (p: Faixa) => `entre ${p.min} e ${p.max}`,
    entreDias: (p: Faixa) => `entre ${p.min} e ${p.max} dias`,
    entreMinutos: (p: Faixa) => `entre ${p.min} e ${p.max} min`,
    entreSegundos: (p: Faixa) => `entre ${p.min} e ${p.max} s`,
    entreSenhas: (p: Faixa) => `entre ${p.min} e ${p.max} senhas erradas`,
    ateCaracteres: (p: Teto) => `no máximo ${p.max} caracteres`,

    nomeDaChave: 'dê um nome à chave',
    ipInvalido: 'há IP ou rede inválida (use 10.0.0.0/8, 127.0.0.1 ou IPv6)',

    nomeDoCombo: '2 a 40 caracteres, letras minúsculas, números e hífen',
    modeloDoEstagio: 'escolha o modelo do estágio',
    comboSemEstagio: 'o combo precisa de ao menos um estágio',
    estagiosDemais: (p: Teto) => `no máximo ${p.max} estágios`,

    idiomaDesconhecido: 'idioma desconhecido',
    fusoDesconhecido: 'fuso horário desconhecido',
    diasInteiros: 'em dias inteiros',

    escolhaAChave: 'Escolha a chave.',
    informeOModelo: 'Informe o modelo.',
    mensagemVazia: 'A mensagem está vazia.',
    mensagemLonga: 'Mensagem longa demais para o teste.',
    conversaLonga: (p: Teto) => `A conversa de teste vai até ${p.max} mensagens: comece outra.`,
    consultaVazia: 'Escreva o que buscar.',
    descricaoVazia: 'Escreva a descrição.',
    descricaoLonga: 'Descrição longa demais para o teste.',

    papelInvalido: 'papel inválido',
    nomeDoConvidado: 'Informe o nome de quem você está convidando.',
    emailInvalido: 'Informe um e-mail válido.',

    informeOIdDoModelo: 'Informe o id do modelo.',
    idDoModeloLongo: (p: Teto) => `Id de modelo com mais de ${p.max} caracteres.`,
    idDoModeloComEspaco: 'Id de modelo não tem espaço.',

    nomeDoModelo: 'Dê um nome ao modelo.',
    /** `minimo` já vem formatado ("1.000"). */
    minimoDeTokens: (p: { minimo: string }) => `o mínimo é ${p.minimo} tokens`,
    nomeDoVirtual: 'comece com mr/ e use letras minúsculas, números, ponto ou hífen',
    alvosDemais: (p: Teto) => `no máximo ${p.max} alvos`,
    escolhaOModeloEntregue: 'Escolha o modelo entregue: só alvo combo dispensa.',

    nomeDoPool: 'Dê um nome ao pool.',
    escolhaUmaConta: 'Escolha pelo menos uma conta.',

    apelido: '2 a 24 caracteres, letras minúsculas, números e hífen',
    etiqueta: 'letras minúsculas, números e hífen',
    etiquetasDemais: (p: Teto) => `no máximo ${p.max} etiquetas`,
    tetoNegativo: 'não pode ser negativo',
    enderecoInvalido: 'endereço http(s) inválido',
    chaveInteira: 'cole a chave inteira do provedor',
    prefixo: '2 a 16 caracteres, começando por letra (letras minúsculas, números e hífen)',
    nomeDoProvedor: 'dê um nome ao provedor',
    aoMenosUmModelo: 'informe ao menos um modelo',

    nomeDaRegra: 'Dê um nome que explique a regra.',
    condicoesDemais: (p: Teto) => `no máximo ${p.max} condições`,

    nomeDaVoz: 'Dê um nome à voz.',
    nomeDaVozLongo: (p: Teto) => `O nome passa de ${p.max} caracteres.`,
    descrevaAVoz: (p: Piso) => `Descreva a voz com pelo menos ${p.min} caracteres.`,
    descricaoDaVozLonga: (p: Teto) => `A descrição passa de ${p.max} caracteres.`,
    textoDeExemploLongo: (p: Teto) => `O texto de exemplo passa de ${p.max} caracteres.`,
    textoDeExemploCurto: (p: Piso) => `O texto de exemplo precisa de pelo menos ${p.min} caracteres (ou deixe em branco).`,
  },

  padrao: {
    obrigatorio: 'obrigatório',
    valorInvalido: 'valor inválido',
    formatoInvalido: 'formato inválido',
    opcaoDesconhecida: 'opção desconhecida',
    numeroInteiro: 'use um número inteiro',
    minimoDeCaracteres: (n: number) => (n === 1 ? 'não pode ficar em branco' : `mínimo de ${n} caracteres`),
    maximoDeCaracteres: (n: number) => `no máximo ${n} caracteres`,
    minimo: (n: number) => `o mínimo é ${n}`,
    maximo: (n: number) => `o máximo é ${n}`,
    minimoDeItens: (n: number) => (n === 1 ? 'escolha pelo menos um' : `escolha pelo menos ${n}`),
    maximoDeItens: (n: number) => `no máximo ${n}`,
    campoQueNaoExiste: (nomes: string) => `campo que não existe: ${nomes}`,
  },

  campos: {
    acao: 'ação',
    alias: 'apelido',
    alvo: 'contas que atendem',
    alvos: 'alvos',
    baseUrl: 'endereço base',
    chave: 'chave',
    condicoes: 'condições',
    conta: 'conta',
    contexto: 'contexto',
    credencial: 'credencial',
    descricao: 'descrição',
    email: 'e-mail',
    escopo: 'alcance',
    esperaMaximaMin: 'espera máxima',
    estagios: 'estágio',
    estrategia: 'estratégia',
    etiquetas: 'etiquetas',
    expiraEmDias: 'validade',
    formato: 'formato',
    fuso: 'fuso horário',
    idioma: 'idioma',
    ips: 'IPs permitidos',
    keepAliveS: 'keep-alive',
    limites: 'limites',
    membros: 'contas',
    mensagens: 'mensagem',
    modelo: 'modelo',
    modelos: 'modelos',
    nome: 'nome',
    maxSimultaneas: 'pedidos simultâneos',
    papel: 'papel',
    peso: 'peso',
    prefixo: 'prefixo',
    responsavel: 'responsável',
    retencaoDias: 'retenção',
    retries: 'novas tentativas',
    rotulo: 'nome de exibição',
    seguranca: 'segurança',
    tentativas: 'tentativas',
    tetoMensalUsd: 'teto por mês',
    texto: 'texto',
    timeoutS: 'tempo limite',
    travaApos: 'trava por senha errada',
    url: 'endereço',
    valor: 'valor',
  },
};

export type TextosDaValidacao = typeof validacao;
