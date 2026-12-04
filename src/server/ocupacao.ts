// Pedidos em andamento em cada conta, em memória (um contador por processo; ver `unico.ts`). É o que o planejador lê
// para deixar a conta fora da rota quando ela já está no teto de simultâneas (`Account.maxConcurrent`), e o que o
// executor usa para segurar a vaga da conta até o fim da resposta (no stream, até o último byte).
import { unicoNoProcesso } from '@/server/unico';

const emCurso = unicoNoProcesso('ocupacao', () => new Map<string, number>());

/** Quantos pedidos a conta atende agora. */
export function pedidosEmCurso(contaId: string): number {
  return emCurso.get(contaId) ?? 0;
}

/**
 * Pega uma vaga na conta. Null = já está no teto (0 ou menos = sem limite: sempre pega). A função devolvida libera a
 * vaga e pode ser chamada mais de uma vez: só a primeira conta.
 */
export function ocuparConta(contaId: string, maximo: number): (() => void) | null {
  const agora = pedidosEmCurso(contaId);
  if (maximo > 0 && agora >= maximo) return null;
  emCurso.set(contaId, agora + 1);
  let liberada = false;
  return () => {
    if (liberada) return;
    liberada = true;
    const n = pedidosEmCurso(contaId) - 1;
    if (n > 0) emCurso.set(contaId, n);
    else emCurso.delete(contaId);
  };
}

/** Só para os testes. */
export function zerarOcupacao(): void {
  emCurso.clear();
}
