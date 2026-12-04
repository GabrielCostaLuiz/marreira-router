import type { TextosDosRotulos } from '../pt/rotulos';

export const rotulos = {
  estrategia: {
    quota: { rotulo: 'Quota-aware', curto: 'Quota', descricao: 'Prefers the account with the most quota headroom and the window that renews soonest. Avoids burning one account while another sits idle.' },
    priority: { rotulo: 'Priority', curto: 'Priority', descricao: 'Uses the first account on the list until its quota runs out or it fails, then the next one.' },
    'round-robin': { rotulo: 'Round-robin', curto: 'Round-robin', descricao: 'Alternates between the healthy accounts on every request.' },
    weighted: { rotulo: 'Weighted round-robin', curto: 'Weighted', descricao: 'Spreads the requests by the weight set on each account.' },
    'least-used': { rotulo: 'Least used', curto: 'Least used', descricao: 'Picks the account with the fewest tokens consumed in the last 5 hours.' },
    latency: { rotulo: 'Lowest latency', curto: 'Latency', descricao: 'Draws two candidates and uses the one with the lowest recent latency.' },
    cost: { rotulo: 'Lowest cost', curto: 'Cost', descricao: 'Sorts by the estimated cost of the request; a subscription counts as zero cost.' },
    random: { rotulo: 'Random', curto: 'Random', descricao: 'Draws among the healthy accounts, with no memory.' },
  },

  portao: {
    quota: { rotulo: 'Quota exhausted or out of credit (429, 402)', curto: '429' },
    '5xx': { rotulo: 'Provider error (5xx)', curto: '5xx' },
    timeout: { rotulo: 'Timed out', curto: 'timeout' },
    context: { rotulo: 'Context over the limit', curto: 'context' },
    budget: { rotulo: 'Key budget reached', curto: 'budget' },
    auth: { rotulo: 'Invalid credential (401/403)', curto: '401' },
  },

  estadoDaConta: { ok: 'Active', warn: 'High quota', cooldown: 'Cooling down', error: 'Failing', paused: 'Paused' },

  circuito: {
    closed: { rotulo: 'Closed', descricao: 'Normal traffic' },
    half: { rotulo: 'Half-open', descricao: 'Testing with one probe request' },
    open: { rotulo: 'Open', descricao: 'Out of routing until the next probe' },
  },

  tipoDeProvedor: {
    oauth: { rotulo: 'Subscription', descricao: 'OAuth login of a subscription (quota per window)' },
    apikey: { rotulo: 'API key', descricao: 'Pay-as-you-go or prepaid plan' },
    free: { rotulo: 'Free', descricao: 'Free quota, with its own limits' },
    local: { rotulo: 'Local', descricao: 'Model running on your machine or network' },
    webCookie: { rotulo: 'Web session', descricao: "Cookie of a session on the provider's site" },
  },

  janela: { cincoHoras: '5 h window', semanal: 'Weekly', creditos: 'Credits' },
  chaveTerminada: (final) => `key …${final}`,

  motivo: {
    chave_invalida: 'invalid key',
    chave_expirada: 'expired key',
    chave_revogada: 'revoked key',
    ip_recusado: "IP outside the key's list",
    orcamento_esgotado: 'key budget exhausted',
    modelo_fora_da_chave: 'model not allowed on the key',
    seletor_recusado: 'the key does not allow choosing an account',
    modelo_ausente: 'request without a model',
    modelo_desconhecido: 'no provider serves the model',
    provedor_desconhecido: 'unknown provider prefix',
    combo_desconhecido: 'combo does not exist',
    combo_inativo: 'combo turned off',
    virtual_sem_modelo: 'virtual model with no model set',
    sem_rota: 'no account available',
    conta_ocupada: 'every account at its concurrent-request limit',
  },
  semMotivo: 'no route',
  asTentativasFalharam: (classe) => `the attempts failed: ${classe}`,
} satisfies TextosDosRotulos;
