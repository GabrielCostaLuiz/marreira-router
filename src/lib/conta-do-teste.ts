// Por qual conta o teste de um modelo passa quando ninguém escolhe: a mais saudável agora, empate pela ordem de
// prioridade. Fonte única do servidor (buscador e testador) e do seletor do cartão "Modelos servidos".
const ORDEM: Record<string, number> = { ok: 0, warn: 1, cooldown: 2, error: 3, paused: 4 };

export function contaPadraoDoTeste<T extends { status: string }>(contas: readonly T[]): T | null {
  let melhor: T | null = null;
  for (const c of contas) if (!melhor || (ORDEM[c.status] ?? 5) < (ORDEM[melhor.status] ?? 5)) melhor = c;
  return melhor;
}

/**
 * O modelo do teste quando o provedor não tem nenhum ligado (OpenRouter e os outros que repassam qualquer id): um da lista
 * ao vivo. Grátis (`:free`) primeiro, para a chave não ser julgada pelo saldo; só conversa (fala e transcrição têm teste próprio).
 */
export function modeloParaOTeste(modelos: readonly { id: string; servico: string | null }[]): string | null {
  const conversa = modelos.filter((m) => m.servico === null);
  return (conversa.find((m) => m.id.endsWith(':free')) ?? conversa[0])?.id ?? null;
}

/** A frase do teste de fala: curta (6 caracteres do crédito) e longa o bastante para o áudio não vir vazio. */
export const FRASE_DO_TESTE_DE_FALA = 'Teste.';
