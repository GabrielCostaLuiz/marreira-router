import type { TextosDaCompressao } from '../pt/compressao';

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const compressao = {
  modo: { desligado: 'Off', observar: 'Observe', aplicar: 'Apply' },
  perfil: { seguro: 'Safe', equilibrado: 'Balanced', agressivo: 'Aggressive' },
  concisa: { desligada: 'Off', leve: 'Light', media: 'Medium', forte: 'Strong' },
  origem: { cabecalho: 'from the request', chave: 'from the key', combo: 'from the combo', provedor: 'from the provider', instancia: 'from the instance' },
  etapa: { ansi: 'terminal controls', json: 'JSON whitespace', linhas: 'repeated lines', resumo: 'command summary', corte: 'middle cut', copia: 'output already sent' },

  rastro: {
    titulo: { aplicar: 'Compression applied', observar: 'Compression observed' },
    detalhe: (p) => `${p.perfil} profile (policy ${p.origem}): ${p.antes} → ${p.depois} characters (${p.pct} less) · ${p.etapas} · ${p.ms}`,
    nada: (perfil, origem) => `${perfil} profile (policy ${origem}): nothing to shrink in this request.`,
    etapa: (nome, blocos) => `${nome} in ${qtd(blocos, 'block', 'blocks')}`,
    soObservou: 'The request went out as it came.',
    concisa: 'Concise reply',
    concisaDetalhe: (nivel, origem) => `${nivel} level (policy ${origem}): the instruction was added to the system prompt.`,
  },
} satisfies TextosDaCompressao;
