// Tela de Saúde (`src/app/(painel)/saude/`): as quatro leituras, a tabela de contas, o gráfico de latência, as últimas
// falhas e o cartão fixo de como o roteador reage. O cabeçalho da tela mora em `cabecalhos.ts`, o nome de cada bloco da
// faixa de 24 h em `pecas.ts` e os botões de religar em `contas.ts` (`acoes`), que a tela do provedor também usa.

export const saude = {
  leituras: {
    rotulo: 'Circuitos e esperas',
    fechado: { rotulo: 'Circuito fechado', meta: 'contas com tráfego normal' },
    meioAberto: { rotulo: 'Meio-aberto', meta: 'a próxima requisição testa a conta' },
    aberto: { rotulo: 'Aberto', meta: 'fora da rota' },
    emEspera: { rotulo: 'Em espera', meta: 'aguardando a cota renovar' },
  },

  contas: {
    titulo: 'Contas nas últimas 24 horas',
    texto: 'Cada bloco é meia hora, pelas tentativas reais. Passe o mouse para ver o horário.',
    colunas: { conta: 'Conta', circuito: 'Circuito', ultimas24h: 'Últimas 24 h', sucesso: 'Sucesso' },
    disponibilidade: (ref: string) => `Disponibilidade de ${ref} nas últimas 24 horas`,
    tentativas: (n: number) => `${n} ${n === 1 ? 'tentativa' : 'tentativas'} em 24 h`,
    vazio: { titulo: 'Nenhuma conta', texto: 'Conecte um provedor para acompanhar a saúde das contas aqui.' },
  },

  latencia: {
    titulo: 'Latência · 24 h',
    texto: 'Mediana e p95 por hora, das tentativas que deram certo.',
    provedorDoGrafico: 'Provedor do gráfico',
    /** `provedor` é o nome do provedor escolhido no gráfico, ou null quando o gráfico é de todos. */
    descricao: (provedor: string | null) => `Latência mediana e p95 por hora nas últimas 24 horas${provedor ? ` (${provedor})` : ''}`,
  },

  falhas: {
    titulo: 'Últimas falhas',
    texto: 'Tentativas que não deram certo nas últimas 24 h.',
    semResposta: 'sem resposta',
    vazio: { titulo: 'Nenhuma falha', texto: 'Nenhuma tentativa falhou nas últimas 24 horas.' },
  },

  /** O cartão fixo do fim: o que cada falha faz com a conta. Os minutos chegam da configuração da instância. */
  reacao: {
    titulo: 'Como o roteador reage a falhas',
    cota: {
      termo: '429 / cota',
      texto: (min: number) => `A conta entra em espera por no máximo ${min} min, mesmo quando o provedor anuncia dias; a requisição segue na hora para a próxima candidata. A primeira tentativa depois da espera confirma se a cota voltou.`,
    },
    erroDoProvedor: {
      termo: '5xx e tempo esgotado',
      texto: (min: number) => `Tenta a próxima conta do estágio. Três falhas seguidas na mesma conta abrem o circuito por até ${min} min.`,
    },
    circuitoAberto: {
      termo: 'Circuito aberto',
      texto: 'A conta sai da rota. Passada a espera, fica meio-aberta: volta como última candidata, e a primeira resposta boa fecha o circuito.',
    },
    naoAutorizado: 'Depois de o motor tentar renovar o token, a conta fica com erro: precisa de login ou chave nova e não volta sozinha.',
    proibido: (min: number) => `Só espera (${min} min): alguns provedores respondem 403 para modelo fora do plano, e a conta continua boa para os outros.`,
  },

  religar: {
    falhou: 'Não foi possível religar a conta.',
  },
};

export type TextosDaSaude = typeof saude;
