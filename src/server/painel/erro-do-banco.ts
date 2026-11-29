// Erro do banco que tem causa conhecida e algo útil a dizer. As operações do painel conferem antes de gravar ("já
// existe", "não existe mais") e recusam com o motivo; entre a conferência e a gravação, outra pessoa (ou o duplo
// clique) pode chegar primeiro, e aí quem responde é a restrição do banco. Sem isto, a tela mostrava "Falha interna. O
// detalhe ficou no log do servidor." para uma situação que a pessoa resolve sozinha recarregando a página.
import { recusas } from '@/i18n/pt/recusas';

/** O código do Prisma e a recusa que o explica (o texto mora no dicionário, `src/i18n/pt/recusas.ts`). */
const CONHECIDOS = {
  // Restrição de valor único (chave primária, nome, apelido).
  P2002: 'bancoJaExiste',
  // Registro que a operação precisava e não achou.
  P2025: 'bancoNaoExisteMais',
  // Chave estrangeira: o item aponta para outro que não existe, ou ainda é apontado por outro.
  P2003: 'bancoItemEmUso',
  // Conflito de escrita ou impasse entre duas transações.
  P2034: 'bancoTenteDeNovo',
} as const;

export type RecusaDoBanco = (typeof CONHECIDOS)[keyof typeof CONHECIDOS];

/**
 * O que mostrar para um erro conhecido do Prisma (pelo código, sem depender da classe); `null` para o resto. `recusa` é
 * o código que o `executar` traduz; `titulo` e `mensagem` vêm em português, para o log.
 */
export function recusaDoBanco(erro: unknown): { codigo: string; recusa: RecusaDoBanco; titulo: string; mensagem: string } | null {
  const codigo = typeof erro === 'object' && erro !== null && 'code' in erro && typeof erro.code === 'string' ? erro.code : null;
  if (!codigo || !Object.hasOwn(CONHECIDOS, codigo)) return null;
  const recusa = CONHECIDOS[codigo as keyof typeof CONHECIDOS];
  return { codigo, recusa, ...recusas[recusa] };
}
