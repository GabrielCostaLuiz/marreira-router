// Saída idêntica a uma anterior da mesma conversa vira um ponteiro para a primeira (o agente que roda `git status` dez
// vezes, ou relê o mesmo arquivo). O conteúdo continua no pedido, uma vez. Depende só dos blocos ANTERIORES: acrescentar
// um turno não muda o que já foi mandado.
import type { Bloco } from './blocos';

type Corpo = Record<string, unknown>;

/**
 * Quando a primeira ocorrência pode sumir DEPOIS do roteador, o ponteiro apontaria para nada: o provedor limpando saídas
 * antigas (`context_management` da Anthropic; limpar só o raciocínio não atrapalha) ou cortando o meio da conversa
 * (`truncation: auto` do Responses).
 */
export function podeApontar(corpo: Corpo): boolean {
  if (corpo.truncation === 'auto') return false;
  const gestao = corpo.context_management as { edits?: unknown } | null | undefined;
  if (!gestao) return true;
  return Array.isArray(gestao.edits) && gestao.edits.every((e: { type?: unknown } | null) => String(e?.type ?? '').startsWith('clear_thinking'));
}

/** Começo da saída, para o modelo achá-la: uma linha curta, sem cortar um emoji no meio. */
function comeco(texto: string): string {
  const linha = texto.slice(0, 400).split('\n').find((l) => l.trim()) ?? '';
  return JSON.stringify([...linha.trim().replace(/[\x00-\x1f]+/g, ' ')].slice(0, 80).join('').toWellFormed());
}

export function ponteiro(primeiro: Bloco): string {
  return `[Identical to the earlier ${primeiro.ferramenta ?? 'tool'} result above that starts with ${comeco(primeiro.texto)}. Not repeated here.]`;
}

/** Para cada bloco, o anterior de que ele é cópia (ou null). Só os que valem a troca. */
export function copiasDe(blocos: Bloco[], minimo: number): Array<Bloco | null> {
  const primeiros = new Map<string, Bloco>();
  return blocos.map((b) => {
    if (b.texto.length < minimo) return null;
    const primeiro = primeiros.get(b.texto);
    if (!primeiro) {
      primeiros.set(b.texto, b);
      return null;
    }
    return ponteiro(primeiro).length < b.texto.length ? primeiro : null;
  });
}
