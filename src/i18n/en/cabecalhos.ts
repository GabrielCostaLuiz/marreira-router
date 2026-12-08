import type { TextosDosCabecalhos } from '../pt/cabecalhos';

export const cabecalhos = {
  requisicoes: {
    sobretitulo: 'Operations',
    titulo: 'Requests',
    descricao: 'Every call with the route it took, how many attempts it needed and what it cost. Click a row to see the decision trace.',
  },
  simulador: {
    sobretitulo: 'Operations',
    titulo: 'Route simulator',
    descricao: 'Build a request and see, without calling any provider, which account would serve it and why. On the API, the same result comes with the `X-MR-Dry-Run: 1` header.',
  },
  conversaDeTeste: {
    sobretitulo: 'Operations',
    titulo: 'Route simulator',
    descricao: 'Chat through the real router, with the key you pick, and see which account answered, the tokens and the cost.',
  },
  buscaDeTeste: {
    sobretitulo: 'Operations',
    titulo: 'Route simulator',
    descricao: 'Search the web through the real router, with the key you pick, and see the sources the provider returned.',
  },
  imagemDeTeste: {
    sobretitulo: 'Operations',
    titulo: 'Route simulator',
    descricao: 'Generate an image through the real router, with the key you pick, and see the result.',
  },
  videoDeTeste: {
    sobretitulo: 'Operations',
    titulo: 'Route simulator',
    descricao: 'Create a video through the real router, follow the progress and see the finished file.',
  },
  saude: {
    sobretitulo: 'Health',
    titulo: 'Account health',
    descricao: 'How each account is responding. An open circuit takes the account off the route until it answers well again; a cooldown is the automatic pause after a 429.',
  },
  provedores: {
    sobretitulo: 'Routing',
    titulo: 'Providers & accounts',
    descricao: 'Each provider takes several accounts. The strategy picks which account serves, and the router switches by itself when one runs out of quota, fails or goes into cooldown.',
  },
  pools: {
    sobretitulo: 'Routing',
    titulo: 'Account pools',
    descricao: 'A pool groups accounts from one or several providers under a single name. Combos, virtual models and keys point to the pool, so who joins or leaves it changes in one place.',
  },
  combos: {
    sobretitulo: 'Routing',
    titulo: 'Combos',
    descricao: 'A combo is a name the client calls as if it were a model. Behind it, a line of stages: if the first one runs out or fails, the next takes over, and the client never notices.',
  },
  combo: {
    sobretitulo: 'Routing · Combos',
    titulo: 'New combo',
    descricao: 'Build the line from top to bottom. The request enters at stage 1; each gate says why it drops to the next one.',
  },
  modelos: {
    sobretitulo: 'Routing',
    titulo: 'Models',
    descricao: 'Each model has a single name, even when several providers serve it. The router picks where it goes out; the reference price feeds the cost and the equivalent of every request.',
  },
  regras: {
    sobretitulo: 'Routing',
    titulo: 'Rules',
    descricao: 'Decisions that look at the request before the combo: who asked, the size, whether it has an image, the time, the key. They run in order; filters and preferences add up, and the first route change wins.',
  },
  chaves: {
    sobretitulo: 'Access',
    titulo: 'API keys',
    descricao: 'Each key says exactly what it reaches: which accounts of each provider, which models and combos, how much it can spend and where it can call from.',
  },
  novaChave: {
    sobretitulo: 'Access · API keys',
    titulo: 'New API key',
    descricao: 'Choose, provider by provider, which accounts this key reaches. The summary on the side shows the real reach as you tick.',
  },
  editarChave: {
    sobretitulo: 'Access · API keys',
    titulo: 'Edit key scope',
    descricao: 'The key value does not change: only what it reaches, the limits and the expiry.',
  },
  chave: { sobretitulo: 'Access · API key', titulo: 'API key', descricao: null },
  endpoint: {
    sobretitulo: 'Access',
    titulo: 'Endpoint',
    descricao: 'Where the router listens, in which formats, and how a client picks account, session and strategy from the request itself.',
  },
  integracoes: {
    sobretitulo: 'Access',
    titulo: 'Integrations',
    descricao: 'Point your coding tools at the router. Each one uses its own key, with the right scope, and all of them go through the same combos. Nothing here touches the global configuration of the tool.',
  },
  configuracoes: {
    sobretitulo: 'System',
    titulo: 'Settings',
    descricao: 'Instance defaults, retention, login lockout, team, import, audit log and version.',
  },
  seguranca: {
    sobretitulo: 'System',
    titulo: 'Account security',
    descricao: 'How you sign in to the panel. What applies to the whole instance (session length, lockout after wrong passwords) lives in Settings.',
  },
} satisfies TextosDosCabecalhos;
