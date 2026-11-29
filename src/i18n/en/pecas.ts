import type { TextosDasPecas } from '../pt/pecas';

export const pecas = {
  carregando: 'Loading…',

  estado: {
    volta: (quando) => `back ${quando}`,
    modeloEmEspera: (quando) => `cooling down · back ${quando}`,
    circuito: (estado) => `Circuit ${estado.toLowerCase()}`,
  },

  copiar: {
    copiado: 'Copied to the clipboard',
    falhou: 'Could not copy: select the text and use Ctrl+C.',
  },

  semRastro: 'No trace recorded for this request.',

  grafico: {
    semDados: 'No data in this period.',
    semDado: 'no data',
    bloco: { ok: 'Normal', warn: 'Degraded', hold: 'Cooling down (quota)', down: 'Down', off: 'No traffic' },
  },

  mapa: {
    descricao: 'Route map: connected keys, combos and accounts',
    entrada: 'INPUT · KEYS',
    decisao: 'DECISION · COMBOS AND DIRECT MODEL',
    saida: 'OUTPUT · ACCOUNTS',
    pedido: ['request', 'requests'],
    chave: (nome) => `Key ${nome}`,
    conta: (ref, estado) => `Account ${ref}, ${estado.toLowerCase()}`,
    ultimas24h: '24 h',
    direto: 'Direct model',
    diretoExemplo: 'prefix/model@account',
  },
} satisfies TextosDasPecas;
