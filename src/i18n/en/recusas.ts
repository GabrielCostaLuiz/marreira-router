import type { TextosDasRecusas } from '../pt/recusas';

const lista = (itens: string[]) => itens.join('; ');

export const recusas = {
  // ── src/server/painel/acao.ts ──
  sessaoEncerrada: { titulo: 'Session ended', mensagem: 'Sign in to the panel again to continue.' },
  semPermissao: { titulo: 'No permission', mensagem: 'Your role does not allow this action. Ask an administrator.' },
  dadosInvalidos: { titulo: 'Invalid data', mensagem: (p) => p.problema ?? 'check the form' },
  falhaInterna: { titulo: 'Could not complete', mensagem: 'Internal failure. The detail is in the server log.' },

  // ── src/server/painel/erro-do-banco.ts ──
  bancoJaExiste: { titulo: 'Already exists', mensagem: 'An item with this name or identifier already exists (someone else may have just created it). Reload the page and pick another.' },
  bancoNaoExisteMais: { titulo: 'No longer exists', mensagem: 'This item was removed or changed by someone else while the screen was open. Reload the page.' },
  bancoItemEmUso: { titulo: 'Item in use', mensagem: 'The item you referred to no longer exists, or this one is still used by another. Reload the page and check what depends on it.' },
  bancoTenteDeNovo: { titulo: 'Try again', mensagem: 'Another change happened at the same time. Try again.' },

  // ── src/server/painel/pools.ts ──
  poolContaSumiu: { titulo: 'Account not found', mensagem: 'One of the chosen accounts no longer exists. Reload the page and choose again.' },
  poolNaoExiste: { titulo: 'Pool not found', mensagem: 'This pool no longer exists.' },
  poolEmUso: {
    titulo: 'This pool is in use',
    mensagem: (p) => `The pool is used by: ${lista([...p.combos.map((c) => `combo ${c}`), ...p.virtuais.map((v) => `virtual model ${v}`), ...p.chaves.map((k) => `key "${k}"`)])}. Take the pool out of there before deleting it.`,
  },
} satisfies TextosDasRecusas;
