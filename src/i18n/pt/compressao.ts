// O compressor: nomes de modo, perfil, etapa e nível, e o que se escreve sobre ele no rastro e nas telas.
const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const compressao = {
  modo: { desligado: 'Desligada', observar: 'Observar', aplicar: 'Aplicar' },
  perfil: { seguro: 'Seguro', equilibrado: 'Equilibrado', agressivo: 'Agressivo' },
  concisa: { desligada: 'Desligada', leve: 'Leve', media: 'Média', forte: 'Forte' },
  origem: { cabecalho: 'do pedido', chave: 'da chave', combo: 'do combo', provedor: 'do provedor', instancia: 'da instância' },
  /** Cada etapa, e o dedupe (`copia`). */
  etapa: { ansi: 'controles do terminal', json: 'espaços de JSON', linhas: 'linhas repetidas', resumo: 'resumo de comando', corte: 'corte do meio', copia: 'saída já enviada' },

  rastro: {
    titulo: { aplicar: 'Compressão aplicada', observar: 'Compressão observada' },
    detalhe: (p: { perfil: string; origem: string; antes: string; depois: string; pct: string; etapas: string; ms: string }) =>
      `Perfil ${p.perfil.toLowerCase()} (política ${p.origem}): ${p.antes} → ${p.depois} caracteres (${p.pct} a menos) · ${p.etapas} · ${p.ms}`,
    nada: (perfil: string, origem: string) => `Perfil ${perfil.toLowerCase()} (política ${origem}): nada a encolher neste pedido.`,
    etapa: (nome: string, blocos: number) => `${nome} em ${qtd(blocos, 'bloco', 'blocos')}`,
    /** No modo observar, o pedido segue como veio. */
    soObservou: 'O pedido seguiu como veio.',
    concisa: 'Resposta concisa',
    concisaDetalhe: (nivel: string, origem: string) => `Nível ${nivel.toLowerCase()} (política ${origem}): a instrução foi acrescentada ao system.`,
  },
};

export type TextosDaCompressao = typeof compressao;
