// Texto das peças que toda tela usa (`src/components/`): estado de conta e de circuito, copiar, rastro, gráficos, mapa
// de rotas e o aviso de carregando. O nome de cada estado mora em `rotulos.ts`.
import type { Par } from './comum';

export const pecas = {
  carregando: 'Carregando…',

  estado: {
    /** `quando` já vem formatado: "em 4 min". */
    volta: (quando: string) => `volta ${quando}`,
    modeloEmEspera: (quando: string) => `em espera · volta ${quando}`,
    /** `estado` é o nome do estado do circuito, como em `rotulos.circuito`. */
    circuito: (estado: string) => `Circuito ${estado.toLowerCase()}`,
  },

  copiar: {
    copiado: 'Copiado para a área de transferência',
    falhou: 'Não deu para copiar: selecione o texto e use Ctrl+C.',
  },

  semRastro: 'Sem rastro gravado para esta requisição.',

  grafico: {
    semDados: 'Sem dados no período.',
    semDado: 'sem dado',
    bloco: { ok: 'Normal', warn: 'Degradado', hold: 'Em espera (cota)', down: 'Fora do ar', off: 'Sem tráfego' },
  },

  mapa: {
    descricao: 'Mapa de rotas: chaves, combos e contas conectadas',
    entrada: 'ENTRADA · CHAVES',
    decisao: 'DECISÃO · COMBOS E MODELO DIRETO',
    saida: 'SAÍDA · CONTAS',
    pedido: ['pedido', 'pedidos'] as Par,
    chave: (nome: string) => `Chave ${nome}`,
    conta: (ref: string, estado: string) => `Conta ${ref}, ${estado.toLowerCase()}`,
    ultimas24h: '24 h',
    direto: 'Modelo direto',
    diretoExemplo: 'prefixo/modelo@conta',
  },
};

export type TextosDasPecas = typeof pecas;
