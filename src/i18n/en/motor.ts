import type { TextosDoMotor } from '../pt/motor';

export const motor = {
  tokens: (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })}M` : `${Math.round(n / 1e3)}K`),
  semResposta: 'no response',

  anexo: { imagem: 'image', pdf: 'PDF or file', audio: 'audio' },

  chave: {
    titulo: (nome) => `Key “${nome}”`,
    valida: (n) => `Valid · ${n} ${n === 1 ? 'account' : 'accounts'} in scope`,
  },

  modeloFixo: {
    titulo: 'Fixed model of the key',
    detalhe: (pedido, fixo) => `Request for “${pedido}” changed to ${fixo}.`,
  },

  regra: {
    titulo: (nome) => `Rule: ${nome}`,
    ignorada: 'Ignored: another route rule already applied.',
    trocou: (rota) => `Route changed to ${rota}.`,
    capacidades: (lista) => `capabilities: ${lista}`,
    contexto: (tokens) => `context ≥ ${tokens} tokens`,
    exige: (partes) => `Only models with ${partes.join(' and ')}.`,
    prefere: (contas) => `Accounts ${contas} go to the front.`,
    nenhuma: 'Rules',
    nenhumaSeAplicou: (ativas) => `${ativas} active ${ativas === 1 ? 'rule' : 'rules'} evaluated; none applied.`,
  },

  orcamento: {
    titulo: 'Key budget reached',
    detalhe: 'Only routes with no pay-per-use cost (subscription, free or local).',
  },

  estagio: {
    combo: (combo, n) => `Combo ${combo} · stage ${n}`,
    virtual: (modelo, n) => `Virtual model ${modelo} · target ${n}`,
    provedor: (nome) => `Provider ${nome}`,
    qualquer: (modelo) => `Any provider that serves ${modelo}`,
    pool: (nome) => `pool ${nome}`,
    provedorInteiro: (nome) => `${nome} (all accounts)`,
    contasEscolhidas: (n) => `${n} selected ${n === 1 ? 'account' : 'accounts'}`,
    candidatas: (n) => `${n} ${n === 1 ? 'candidate' : 'candidates'}`,
    fora: (n) => `${n} out`,
  },

  bloqueio: {
    semRota: 'No route available',
    recusado: 'Request refused',
    detalhe: (mensagem, http) => `${mensagem} Response ${http}.`,
  },

  recusas: {
    chaveRevogada: (chave) => `The key "${chave}" was revoked.`,
    chaveExpirada: (chave) => `The key "${chave}" has expired.`,
    ipFora: (ip, chave) => `The IP ${ip} is not on the list of the key "${chave}".`,
    ipDesconhecido: (chave) =>
      `The key "${chave}" only accepts the IPs on its list, and the client IP is unknown: the list only works with Marreira Router behind a trusted proxy (MR_PROXIES_CONFIAVEIS).`,
    modeloAusente: 'The request did not set the "model" field.',
    seletorRecusado: (seletor) => `This key does not allow choosing accounts (${seletor}).`,
    modeloForaDaChave: (modelo) => `The key does not allow the model ${modelo}.`,
    comboForaDaChave: (combo) => `The key does not allow the combo ${combo}.`,
    orcamentoEsgotado: (chave) => `The key "${chave}" has reached its budget.`,
    comboDesconhecido: (combo) => `Combo "${combo}" does not exist.`,
    comboInativo: (combo) => `The combo "${combo}" is turned off.`,
    virtualDesconhecido: (modelo) => `Virtual model "${modelo}" does not exist.`,
    virtualSemModelo: (modelo, alvo) => `The virtual model "${modelo}" does not set the model for target ${alvo}.`,
    provedorDesconhecido: (provedor) => `Provider "${provedor}" is not connected.`,
    modeloDesconhecido: (modelo, parecidos) => `No connected provider serves "${modelo}".${parecidos.length ? ` Similar: ${parecidos.join(', ')}.` : ''}`,
    semSchema:
      'The request carries a JSON schema and no account on this route guarantees it (the provider’s format has no structured output). Use a Claude, Codex or OpenAI family model, or drop the schema from the request.',
    semAnexo: (anexos) =>
      `The request carries ${anexos} and no model on this route receives it through this API format. Ask for a model that does (see \`attachments\` in /v1/models), use another API format or drop the attachment.`,
    semServico: (servico) =>
      `No provider this key reaches does ${servico} with the requested model. Use prefix/model of a provider that does (e.g. openai/text-embedding-3-small).`,
    semRota: (volta) => `No account available in any stage.${volta ? ` The first account is back at ${volta}.` : ''}`,
    contasOcupadas: 'Every account on this route is at its concurrent-request limit. Try again in a moment (see Retry-After).',
  },

  fora: {
    escopo: 'outside the key’s scope',
    seletor: (seletor) => `does not match the selector ${seletor}`,
    naoServe: (modelo) => `the provider does not serve ${modelo}`,
    automatico: 'not in auto-routing (only serves when requested by name)',
    semVisao: (modelo) => `${modelo} has no vision and the request carries an image`,
    naoLeAnexo: (modelo, provedor, anexo) => `${modelo} on ${provedor} does not receive ${anexo}, and the request carries one`,
    naoConverteAnexo: (anexo, provedor) => `the router does not convert ${anexo} from this API format to ${provedor}`,
    semServico: (provedor, servico) => `${provedor} does not do ${servico}`,
    semSchema: (provedor) => `${provedor} does not guarantee the requested JSON schema`,
    semCapacidade: (lista) => `model without ${lista}`,
    contexto: (tem, pedido) => `context of ${tem} tokens, smaller than the request (${pedido})`,
    pausada: 'paused',
    emEspera: (ate, erro) => `in cooldown until ${ate}${erro ? ` (${erro})` : ''}`,
    modeloEmEspera: (modelo, ate, erro) => `${modelo} in cooldown on this account until ${ate} (${erro})`,
    comErro: (erro) => `in error${erro ? ` (${erro})` : ''}`,
    circuitoAberto: 'circuit open: out until the next probe',
    lotada: (emCurso, maximo) => `at the account's concurrent-request limit (${emCurso} of ${maximo})`,
    cobrada: 'billed by use, and the key budget only allows zero-cost routes',
  },

  posicao: {
    emSondagem: (motivo) => `${motivo}; circuit being probed`,
    preferida: (motivo) => `${motivo}; preferred by a rule`,
    afinidade: 'session affinity (reuses the prompt cache)',
    folga: (pct) => `${pct} of quota headroom`,
    semCota: 'quota not reported by the provider',
    prioridade: (n) => `priority ${n}`,
    vezDela: 'its turn in the round-robin',
    proxima: 'next in the round-robin',
    peso: (n) => `weight ${n}`,
    tokens5h: (n) => `${n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n)} tokens in the last 5 h`,
    semMedida: 'latency not measured yet: goes in to be measured',
    p95: (ms) => `p95 of ${ms} ms`,
    melhorDeDuas: (motivo) => `${motivo} (better of two drawn)`,
    semCusto: 'no pay-per-use cost',
    preco: (usd) => `US$ ${usd} per million (input + output)`,
    cobrado: 'billed by use',
    sorteio: 'random draw',
  },

  falha: {
    permissao: (permissao) => `the key lacks the permission ${permissao}: grant it on the key, on the provider’s site, or use an unrestricted key`,
    voltaAnunciada: (resumo, quando) => `${resumo} (the provider says it is back on ${quando}; confirming with a probe)`,
    credencialRecusada: (resumo) => `${resumo} (credential refused; sign in to the account again)`,
    acessoNegado: (resumo) => `${resumo} (access denied by the provider)`,
    semSaldo: (resumo) => `${resumo} (the provider account is out of credit: add credit there and use “Test account” to release it)`,
    circuitoAberto: (resumo, n) => `${resumo} (${n} failures in a row: circuit open)`,
  },
} satisfies TextosDoMotor;
