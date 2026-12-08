// Tela Endpoint (`src/app/(painel)/endpoint/`). O texto de cada rota e cabeçalho mora em `api.ts`.
export const endpoint = {
  endereco: {
    titulo: 'Endereço da API',
    texto: 'O mesmo para todos os formatos; o caminho diz qual é. Toda rota /v1 e /v1beta exige uma chave.',
    atendendo: 'Atendendo',
    copiar: 'Copiar endereço',
    metodo: 'Método',
    rota: 'Rota',
    formato: 'Formato',
    /** Seguido do link para Integrações. */
    chave: 'A chave vai em `Authorization: Bearer mr_live_…` ou `x-api-key`. Pedido sem `stream` responde JSON. Para apontar uma ferramenta de código sem mexer na configuração dela, use',
  },

  /** O cartão de tráfego por rota: o que cada rota da API recebeu no período escolhido. */
  trafego: {
    titulo: 'Tráfego por rota',
    /** `periodo` é o `nome` do período ("nos últimos 30 dias"). */
    texto: (periodo: string) => `O que cada rota da API recebeu ${periodo}.`,
  },

  seletor: {
    titulo: 'Escolher contas pela requisição',
    texto: 'Só em chaves com "deixar o cliente escolher contas"; nas outras, o pedido é recusado (403).',
  },

  cabecalhos: {
    titulo: 'Cabeçalhos X-MR',
    texto: 'Nunca seguem ao provedor.',
    cabecalho: 'Cabeçalho',
    sentido: 'Sentido',
    oQueFaz: 'O que faz',
  },

  simulador: {
    titulo: 'Quer ver por onde um pedido iria?',
    antes: 'O',
    link: 'Simulador de rota',
    depois: 'mostra o plano sem chamar provedor, o mesmo que o cabeçalho X-MR-Dry-Run devolve.',
  },
};

export type TextosDoEndpoint = typeof endpoint;
