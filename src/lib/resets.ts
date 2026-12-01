/** Onde a Anthropic manda usar o reset de limite do Claude ("Limit resets" → "Reset for free"). */
export const URL_DOS_RESETS_DO_CLAUDE = 'https://claude.ai/settings/usage';

/** Os provedores em que o painel mostra reset de limite. Só no Codex ele é usado daqui. */
export type TipoDeReset = 'codex' | 'claude';
