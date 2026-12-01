// O detalhe gravado na auditoria (`auditar({ detalhe: (t) => t.contasNoAlcance(3) })`). Fica no idioma da instância,
// que é o de quando foi gravado. O nome da ação é outra história: sai no idioma de quem olha (`auditoria`).
const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const detalhes = {
  /** Quem fez, quando ninguém entrou ainda (senha errada). */
  desconhecido: 'desconhecido',

  acesso: {
    primeiroAcesso: 'proprietário criado no primeiro acesso',
    travou: (senhas: number, minutos: number) => `${senhas} senhas erradas seguidas: conta travada por ${minutos} min`,
    senhaErrada: (n: number, de: number) => `senha errada (${n} de ${de})`,
    faltaDuasEtapas: 'senha certa; falta a verificação em duas etapas',
    metodo: { app: 'app autenticador', recuperacao: 'código de recuperação' },
    senhaMais: (metodo: string, confiavel: boolean) => `senha + ${metodo}${confiavel ? '; navegador confiável por 30 dias' : ''}`,
    codigoRecusado: (metodo: string) => `senha certa, ${metodo} recusado`,
    appConfirmado: 'app autenticador confirmado com o primeiro código',
    codigosAnteriores: 'os 10 códigos anteriores deixaram de valer',
    chaveDeAcesso: 'chave de acesso',
    aceitouConvite: (papel: string) => `aceitou o convite como ${papel}`,
  },

  conta: {
    conectada: (provedor: string, login: boolean) => `Provedor ${provedor}${login ? ' · login pela conta' : ''}`,
    loginPelaConta: 'login pela conta',
    semCredencial: 'sem credencial',
    posicao: (n: number, de: number) => `agora na posição ${n} de ${de}`,
    /** O desfecho de um pedido de reset de limite ao Codex. */
    reset: {
      resetado: 'limite resetado',
      'ja-aceito': 'o pedido anterior já tinha sido aceito',
      'nada-a-resetar': 'o Codex não usou o reset: nada a resetar',
      'sem-reset': 'a conta não tem reset disponível',
      recusado: 'o Codex recusou o pedido',
      incerto: 'sem resposta: não se sabe se o reset foi gasto',
    },
    saiuDe: (chaves: number, pools: number, combos: number) =>
      `saiu de ${qtd(chaves, 'chave', 'chaves')}, ${qtd(pools, 'pool', 'pools')}, ${qtd(combos, 'combo ou modelo virtual', 'combos ou modelos virtuais')}`,
    respondeu: (ms: number, modelo: string, semVozes: string | null) => `respondeu em ${ms} ms (${modelo})${semVozes ? ` · sem a lista de vozes: ${semVozes}` : ''}`,
    falhou: (status: string, mensagem: string) => `${status} · ${mensagem}`,
    amostras: (voz: string, n: number) => `${voz}, ${qtd(n, 'amostra', 'amostras')}`,
  },

  provedor: {
    prefixo: (prefixo: string) => `prefixo ${prefixo}/`,
    compativel: (formato: string, endereco: string) => `${formato} em ${endereco}`,
  },

  chave: {
    alcance: (contas: number) => `${qtd(contas, 'conta', 'contas')} no alcance`,
    valeMais: (chave: string, horas: number) => `${chave} vale mais ${horas} h`,
    encerrada: (chave: string) => `${chave} encerrada na hora`,
  },

  combo: {
    estagios: (n: number) => qtd(n, 'estágio', 'estágios'),
    renomeado: (era: string, citacoes: number) => `era ${era}; ${qtd(citacoes, 'citação atualizada', 'citações atualizadas')}`,
    copia: (de: string) => `cópia de ${de}, nasce desligada`,
    saiuDeChaves: (n: number) => `saiu de ${qtd(n, 'chave', 'chaves')}`,
  },

  pool: {
    criado: (nome: string, contas: number) => `${nome}: ${qtd(contas, 'conta', 'contas')}`,
  },

  modelo: {
    completou: (modelos: string[]) => `${qtd(modelos.length, 'modelo', 'modelos')}: ${modelos.join(', ')}`,
    respondeu: (ms: number, conta: string) => `respondeu em ${ms} ms pela conta ${conta}`,
    falhou: (status: string, conta: string, mensagem: string) => `${status} pela conta ${conta} · ${mensagem}`,
    renomeado: (era: string, chaves: number, regras: number) => `renomeado de ${era}; ${qtd(chaves, 'chave', 'chaves')} e ${qtd(regras, 'regra', 'regras')} atualizadas`,
  },

  regra: {
    acima: (a: string, b: string) => `${a} acima de ${b}`,
    abaixo: (a: string, b: string) => `${a} abaixo de ${b}`,
  },

  importacao: {
    conta: (tipo: string) => `do 9router (${tipo})`,
    resumo: (contas: number, combos: number) => `${qtd(contas, 'conta', 'contas')}, ${qtd(combos, 'combo', 'combos')}`,
  },
};

export type TextosDosDetalhes = typeof detalhes;
