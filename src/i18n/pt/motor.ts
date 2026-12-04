// O que o motor de roteamento (`src/engine/`) escreve: o rastro, o motivo de cada conta ficar fora ou na frente, a
// recusa do plano e o último erro da conta. Sai no idioma da instância (`foto.padroes.idioma`); no Simulador, no de quem
// está olhando. O que vem do provedor passa como veio.
export const motor = {
  /** Contagem de tokens do rastro: "200 mil", "1,5 milhão". */
  tokens: (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${n >= 2e6 ? 'milhões' : 'milhão'}` : `${Math.round(n / 1e3)} mil`),
  semResposta: 'sem resposta',

  /** O nome de cada tipo de anexo no meio de uma frase. */
  anexo: { imagem: 'imagem', pdf: 'PDF ou arquivo', audio: 'áudio' },

  chave: {
    titulo: (nome: string) => `Chave “${nome}”`,
    valida: (n: number) => `Válida · ${n} ${n === 1 ? 'conta' : 'contas'} no escopo`,
  },

  modeloFixo: {
    titulo: 'Modelo fixo da chave',
    detalhe: (pedido: string, fixo: string) => `Pedido “${pedido}” trocado por ${fixo}.`,
  },

  regra: {
    titulo: (nome: string) => `Regra: ${nome}`,
    ignorada: 'Ignorada: outra regra de rota já valeu.',
    trocou: (rota: string) => `Rota trocada para ${rota}.`,
    capacidades: (lista: string) => `capacidades: ${lista}`,
    contexto: (tokens: string) => `contexto ≥ ${tokens} tokens`,
    exige: (partes: string[]) => `Só modelos com ${partes.join(' e ')}.`,
    prefere: (contas: string) => `Contas ${contas} vão para a frente.`,
    nenhuma: 'Regras',
    nenhumaSeAplicou: (ativas: number) => `${ativas} ${ativas === 1 ? 'regra ativa avaliada' : 'regras ativas avaliadas'}; nenhuma se aplicou.`,
  },

  orcamento: {
    titulo: 'Orçamento da chave atingido',
    detalhe: 'Só rotas sem custo por uso (assinatura, grátis ou local).',
  },

  estagio: {
    combo: (combo: string, n: number) => `Combo ${combo} · estágio ${n}`,
    virtual: (modelo: string, n: number) => `Modelo virtual ${modelo} · alvo ${n}`,
    provedor: (nome: string) => `Provedor ${nome}`,
    qualquer: (modelo: string) => `Qualquer provedor que sirva ${modelo}`,
    pool: (nome: string) => `pool ${nome}`,
    provedorInteiro: (nome: string) => `${nome} (todas as contas)`,
    contasEscolhidas: (n: number) => `${n} ${n === 1 ? 'conta escolhida' : 'contas escolhidas'}`,
    candidatas: (n: number) => `${n} ${n === 1 ? 'candidata' : 'candidatas'}`,
    fora: (n: number) => `${n} fora`,
  },

  bloqueio: {
    semRota: 'Sem rota disponível',
    recusado: 'Pedido recusado',
    detalhe: (mensagem: string, http: number) => `${mensagem} Resposta ${http}.`,
  },

  /** A mensagem de cada recusa do plano (o `error.code` é o mesmo nos dois idiomas). */
  recusas: {
    chaveRevogada: (chave: string) => `A chave "${chave}" foi revogada.`,
    chaveExpirada: (chave: string) => `A chave "${chave}" expirou.`,
    ipFora: (ip: string, chave: string) => `O IP ${ip} está fora da lista da chave "${chave}".`,
    ipDesconhecido: (chave: string) =>
      `A chave "${chave}" só aceita os IPs da lista dela, e o IP do cliente é desconhecido: a lista só vale com o Marreira Router atrás de um proxy confiável (MR_PROXIES_CONFIAVEIS).`,
    modeloAusente: 'O pedido não informou o campo "model".',
    seletorRecusado: (seletor: string) => `Esta chave não permite escolher contas (${seletor}).`,
    modeloForaDaChave: (modelo: string) => `A chave não libera o modelo ${modelo}.`,
    comboForaDaChave: (combo: string) => `A chave não libera o combo ${combo}.`,
    orcamentoEsgotado: (chave: string) => `A chave "${chave}" atingiu o orçamento.`,
    comboDesconhecido: (combo: string) => `Combo "${combo}" não existe.`,
    comboInativo: (combo: string) => `O combo "${combo}" está desativado.`,
    virtualDesconhecido: (modelo: string) => `Modelo virtual "${modelo}" não existe.`,
    virtualSemModelo: (modelo: string, alvo: number) => `O modelo virtual "${modelo}" não define o modelo para o alvo ${alvo}.`,
    provedorDesconhecido: (provedor: string) => `Provedor "${provedor}" não está conectado.`,
    modeloDesconhecido: (modelo: string, parecidos: string[]) => `Nenhum provedor conectado serve "${modelo}".${parecidos.length ? ` Parecidos: ${parecidos.join(', ')}.` : ''}`,
    semSchema:
      'O pedido traz um JSON schema e nenhuma conta desta rota o garante (o formato do provedor não tem saída estruturada). Use um modelo da família Claude, Codex ou OpenAI, ou tire o schema do pedido.',
    semAnexo: (anexos: string) =>
      `O pedido traz ${anexos} e nenhum modelo desta rota o recebe por este formato de API. Peça um modelo que receba (veja \`attachments\` em /v1/models), use outro formato de API ou tire o anexo.`,
    semServico: (servico: string) =>
      `Nenhum provedor que esta chave alcança faz ${servico} com o modelo pedido. Use prefixo/modelo de um provedor que faça (ex.: openai/text-embedding-3-small).`,
    semRota: (volta: string | null) => `Nenhuma conta disponível em nenhum estágio.${volta ? ` A primeira conta volta às ${volta}.` : ''}`,
    contasOcupadas: 'Todas as contas desta rota estão no teto de pedidos simultâneos. Repita em instantes (veja o Retry-After).',
  },

  /** Por que uma conta ficou fora do estágio. */
  fora: {
    escopo: 'fora do escopo da chave',
    seletor: (seletor: string) => `não bate com o seletor ${seletor}`,
    naoServe: (modelo: string) => `o provedor não serve ${modelo}`,
    automatico: 'fora do roteamento automático (só atende quando pedida pelo nome)',
    semVisao: (modelo: string) => `${modelo} não tem visão e o pedido traz imagem`,
    naoLeAnexo: (modelo: string, provedor: string, anexo: string) => `${modelo} em ${provedor} não recebe ${anexo}, e o pedido traz`,
    naoConverteAnexo: (anexo: string, provedor: string) => `o roteador não converte ${anexo} deste formato de API para ${provedor}`,
    semServico: (provedor: string, servico: string) => `${provedor} não faz ${servico}`,
    semSchema: (provedor: string) => `${provedor} não garante o JSON schema pedido`,
    semCapacidade: (lista: string) => `modelo sem ${lista}`,
    contexto: (tem: string, pedido: string) => `contexto de ${tem} tokens, menor que o pedido (${pedido})`,
    pausada: 'pausada',
    emEspera: (ate: string, erro: string | null) => `em espera até ${ate}${erro ? ` (${erro})` : ''}`,
    modeloEmEspera: (modelo: string, ate: string, erro: string) => `${modelo} em espera nesta conta até ${ate} (${erro})`,
    comErro: (erro: string | null) => `com erro${erro ? ` (${erro})` : ''}`,
    circuitoAberto: 'circuito aberto: fora até a próxima sondagem',
    lotada: (emCurso: number, maximo: number) => `no teto de pedidos simultâneos da conta (${emCurso} de ${maximo})`,
    cobrada: 'cobrada por uso, e o orçamento da chave só permite rotas sem custo',
  },

  /** Por que uma conta está nesta posição. */
  posicao: {
    emSondagem: (motivo: string) => `${motivo}; circuito em sondagem`,
    preferida: (motivo: string) => `${motivo}; preferida por regra`,
    afinidade: 'afinidade de sessão (reaproveita o cache de prompt)',
    folga: (pct: string) => `folga de ${pct} na cota`,
    semCota: 'sem cota informada pelo provedor',
    prioridade: (n: number) => `prioridade ${n}`,
    vezDela: 'vez dela no rodízio',
    proxima: 'próxima no rodízio',
    peso: (n: number) => `peso ${n}`,
    tokens5h: (n: number) => `${n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n)} tokens nas últimas 5 h`,
    semMedida: 'latência ainda sem medida: entra para ser medida',
    p95: (ms: number) => `p95 de ${ms} ms`,
    melhorDeDuas: (motivo: string) => `${motivo} (melhor de duas sorteadas)`,
    semCusto: 'sem custo por uso',
    preco: (usd: string) => `US$ ${usd} por milhão (entrada + saída)`,
    cobrado: 'cobrado por uso',
    sorteio: 'sorteio',
  },

  /** O último erro da conta (gravado no banco) e o erro do provedor em forma de ler. */
  falha: {
    permissao: (permissao: string) => `a chave não tem a permissão ${permissao}: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição`,
    voltaAnunciada: (resumo: string, quando: string) => `${resumo} (o provedor diz que volta em ${quando}; confirmando por sondagem)`,
    credencialRecusada: (resumo: string) => `${resumo} (credencial recusada; refaça o login da conta)`,
    acessoNegado: (resumo: string) => `${resumo} (acesso negado pelo provedor)`,
    semSaldo: (resumo: string) => `${resumo} (conta sem saldo no provedor: adicione créditos lá e use “Testar conta” para liberar)`,
    circuitoAberto: (resumo: string, n: number) => `${resumo} (${n} falhas seguidas: circuito aberto)`,
  },
};

export type TextosDoMotor = typeof motor;
