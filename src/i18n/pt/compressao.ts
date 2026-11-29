// O compressor: nomes de modo, perfil, etapa e nível, e o que se escreve sobre ele no rastro e nas telas.
const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const compressao = {
  modo: { desligado: 'Desligada', observar: 'Observar', aplicar: 'Aplicar' },
  perfil: { seguro: 'Seguro', equilibrado: 'Equilibrado', agressivo: 'Agressivo' },
  concisa: { desligada: 'Desligada', leve: 'Leve', media: 'Média', forte: 'Forte' },
  origem: { cabecalho: 'do pedido', chave: 'da chave', combo: 'do combo', provedor: 'do provedor', instancia: 'da instância' },
  /** Cada etapa, e o dedupe (`copia`). */
  etapa: { ansi: 'controles do terminal', json: 'espaços de JSON', linhas: 'linhas repetidas', resumo: 'resumo de comando', corte: 'corte do meio', copia: 'saída já enviada' },

  /** O que cada escolha faz, nas telas. */
  modoTexto: {
    desligado: 'O pedido vai como veio.',
    observar: 'Calcula e grava quanto economizaria; o pedido vai como veio.',
    aplicar: 'Encolhe as saídas de ferramenta antes de mandar.',
  },
  perfilTexto: {
    seguro: 'Nenhuma informação some: tira controles do terminal, espaços de JSON, linhas repetidas e saídas já enviadas.',
    equilibrado: 'Também resume git diff, git log, grep, find e ls. Perde detalhe de saída muito longa.',
    agressivo: 'Também corta o meio de saída com 250 linhas ou mais. O agente pode precisar rodar o comando de novo.',
  },
  concisaTexto: {
    desligada: 'Nenhuma instrução é acrescentada.',
    leve: 'Pede frases completas, sem enrolação.',
    media: 'Pede frases curtas, sem artigo nem rodeio.',
    forte: 'Pede o mínimo de palavras, em estilo telegráfico.',
  },
  campos: { modo: 'Compressão', perfil: 'Perfil', concisa: 'Resposta concisa' },
  herdar: 'Herdar',
  /** `hoje`: o valor da instância, que é a base. */
  herda: {
    chave: (hoje: string) => `Vale a do combo, a do provedor ou a da instância (na instância: ${hoje}).`,
    combo: (hoje: string) => `Vale a do provedor ou a da instância (na instância: ${hoje}).`,
    provedor: (hoje: string) => `Vale a da instância (hoje: ${hoje}).`,
  },
  cartao: {
    titulo: 'Economia de tokens',
    instancia: 'A base de tudo: vale para o que não tem política própria. Comece em Observar e veja na Visão geral quanto economizaria.',
    chave: 'Manda sobre a do combo, a do provedor e a da instância.',
    combo: 'Manda sobre a do provedor e a da instância.',
    provedor: 'Vale para o que vai às contas deste provedor.',
    nota: 'Leitura de arquivo nunca é mexida: o agente edita a partir dela. Num pedido só, `X-MR-Compress: off` desliga.',
    concisaNota: 'A resposta concisa reduz a saída e acrescenta cerca de 1,2 KB ao system de cada pedido.',
    salvar: 'Salvar economia',
    salva: 'Economia de tokens salva',
    salvaTexto: (modo: string, perfil: string, concisa: string) => `Compressão: ${modo}. Perfil: ${perfil}. Resposta concisa: ${concisa}.`,
  },
  /** No detalhe da chave: a média de tokens de saída com e sem a resposta concisa. */
  media: {
    rotulo: 'Saída média por pedido',
    comESem: (com: string, sem: string) => `${com} tokens com resposta concisa · ${sem} sem`,
    so: (com: string) => `${com} tokens com resposta concisa`,
  },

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
