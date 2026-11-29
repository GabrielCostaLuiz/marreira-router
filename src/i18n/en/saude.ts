import type { TextosDaSaude } from '../pt/saude';

export const saude = {
  leituras: {
    rotulo: 'Circuits and cooldowns',
    fechado: { rotulo: 'Closed circuit', meta: 'accounts with normal traffic' },
    meioAberto: { rotulo: 'Half-open', meta: 'the next request tests the account' },
    aberto: { rotulo: 'Open', meta: 'out of routing' },
    emEspera: { rotulo: 'Cooling down', meta: 'waiting for the quota to renew' },
  },

  contas: {
    titulo: 'Accounts over the last 24 hours',
    texto: 'Each block is half an hour, from the real attempts. Hover to see the time.',
    colunas: { conta: 'Account', circuito: 'Circuit', ultimas24h: 'Last 24 h', sucesso: 'Success' },
    disponibilidade: (ref) => `Availability of ${ref} over the last 24 hours`,
    tentativas: (n) => `${n} ${n === 1 ? 'attempt' : 'attempts'} in 24 h`,
    vazio: { titulo: 'No accounts', texto: 'Connect a provider to track account health here.' },
  },

  latencia: {
    titulo: 'Latency · 24 h',
    texto: 'Median and p95 per hour, from the attempts that succeeded.',
    provedorDoGrafico: 'Chart provider',
    descricao: (provedor) => `Median and p95 latency per hour over the last 24 hours${provedor ? ` (${provedor})` : ''}`,
  },

  falhas: {
    titulo: 'Latest failures',
    texto: 'Attempts that did not succeed in the last 24 h.',
    semResposta: 'no response',
    vazio: { titulo: 'No failures', texto: 'No attempt failed in the last 24 hours.' },
  },

  reacao: {
    titulo: 'How the router reacts to failures',
    cota: {
      termo: '429 / quota',
      texto: (min) => `The account goes into cooldown for at most ${min} min, even when the provider announces days; the request moves on right away to the next candidate. The first attempt after the cooldown confirms whether the quota is back.`,
    },
    erroDoProvedor: {
      termo: '5xx and timeouts',
      texto: (min) => `Tries the next account in the stage. Three failures in a row on the same account open the circuit for up to ${min} min.`,
    },
    circuitoAberto: {
      termo: 'Open circuit',
      texto: 'The account leaves routing. Once the cooldown is over it goes half-open: it comes back as the last candidate, and the first good response closes the circuit.',
    },
    naoAutorizado: 'After the engine tries to renew the token, the account is marked as failing: it needs a new sign-in or key and does not come back on its own.',
    proibido: (min) => `Cooldown only (${min} min): some providers answer 403 for a model outside the plan, and the account stays good for the other models.`,
  },

  religar: {
    falhou: 'Could not bring the account back into routing.',
  },
} satisfies TextosDaSaude;
