// Por qual conta o teste de um modelo passa quando ninguém escolhe: a mais saudável agora, empate pela ordem de
// prioridade. Fonte única do servidor (buscador e testador) e do seletor do cartão "Modelos servidos".
const ORDEM: Record<string, number> = { ok: 0, warn: 1, cooldown: 2, error: 3, paused: 4 };

export function contaPadraoDoTeste<T extends { status: string }>(contas: readonly T[]): T | null {
  let melhor: T | null = null;
  for (const c of contas) if (!melhor || (ORDEM[c.status] ?? 5) < (ORDEM[melhor.status] ?? 5)) melhor = c;
  return melhor;
}

/** A frase do teste de fala: curta (6 caracteres do crédito) e longa o bastante para o áudio não vir vazio. */
export const FRASE_DO_TESTE_DE_FALA = 'Teste.';
