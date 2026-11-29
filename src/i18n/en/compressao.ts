import type { TextosDaCompressao } from '../pt/compressao';

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export const compressao = {
  modo: { desligado: 'Off', observar: 'Observe', aplicar: 'Apply' },
  perfil: { seguro: 'Safe', equilibrado: 'Balanced', agressivo: 'Aggressive' },
  concisa: { desligada: 'Off', leve: 'Light', media: 'Medium', forte: 'Strong' },
  origem: { cabecalho: 'from the request', chave: 'from the key', combo: 'from the combo', provedor: 'from the provider', instancia: 'from the instance' },
  etapa: { ansi: 'terminal controls', json: 'JSON whitespace', linhas: 'repeated lines', resumo: 'command summary', corte: 'middle cut', copia: 'output already sent' },

  modoTexto: {
    desligado: 'The request goes out as it came.',
    observar: 'Computes and records how much it would save; the request goes out as it came.',
    aplicar: 'Shrinks tool outputs before sending.',
  },
  perfilTexto: {
    seguro: 'No information is lost: it removes terminal controls, JSON whitespace, repeated lines and outputs already sent.',
    equilibrado: 'Also summarizes git diff, git log, grep, find and ls. Loses detail in very long output.',
    agressivo: 'Also cuts the middle of outputs with 250 lines or more. The agent may need to run the command again.',
  },
  concisaTexto: {
    desligada: 'No instruction is added.',
    leve: 'Asks for full sentences, no padding.',
    media: 'Asks for short sentences, no articles or detours.',
    forte: 'Asks for as few words as possible, telegraphic style.',
  },
  campos: { modo: 'Compression', perfil: 'Profile', concisa: 'Concise reply' },
  herdar: 'Inherit',
  herda: {
    chave: (hoje) => `Uses the combo, provider or instance policy (instance: ${hoje}).`,
    combo: (hoje) => `Uses the provider or instance policy (instance: ${hoje}).`,
    provedor: (hoje) => `Uses the instance policy (now: ${hoje}).`,
  },
  cartao: {
    titulo: 'Token savings',
    instancia: 'The base for everything without a policy of its own. Start with Observe and check in the Overview how much it would save.',
    chave: 'Overrides the combo, provider and instance policies.',
    combo: 'Overrides the provider and instance policies.',
    provedor: 'Applies to what goes to this provider’s accounts.',
    nota: 'File reads are never touched: the agent edits from them. For a single request, `X-MR-Compress: off` turns it off.',
    concisaNota: 'Concise reply shortens the output and adds about 1.2 KB to the system prompt of every request.',
    salvar: 'Save savings',
    salva: 'Token savings saved',
    salvaTexto: (modo, perfil, concisa) => `Compression: ${modo}. Profile: ${perfil}. Concise reply: ${concisa}.`,
  },
  media: {
    rotulo: 'Average output per request',
    comESem: (com, sem) => `${com} tokens with concise reply · ${sem} without`,
    so: (com) => `${com} tokens with concise reply`,
  },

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
