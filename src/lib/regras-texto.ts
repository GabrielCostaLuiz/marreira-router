// Como uma regra do motor se lê em português: rótulo de cada campo, operador e ação, e o valor formatado. Fonte única
// do cartão e do editor da tela de Regras (a forma da regra mora em `src/engine/regras.ts`).
import type { Acao, Condicao } from '@/engine/regras';
import { tokens } from './formato';

export type Campo = Condicao['campo'];

export const CAMPOS: Record<Campo, string> = {
  client: 'Cliente (User-Agent)',
  model: 'Modelo pedido',
  endpoint: 'Formato (rota)',
  input_tokens: 'Tokens de entrada',
  has_images: 'Tem imagem',
  time: 'Horário',
  key: 'Chave',
  key_budget: 'Orçamento do mês usado',
};

export const OPERADORES_DO_CAMPO: Record<Campo, string[]> = {
  client: ['contains', 'matches'],
  model: ['eq', 'matches'],
  endpoint: ['eq'],
  input_tokens: ['gt', 'lt'],
  has_images: ['is'],
  time: ['between'],
  key: ['in'],
  key_budget: ['gt'],
};

export const OPERADORES: Record<string, string> = {
  contains: 'contém',
  matches: 'casa com (curinga *)',
  eq: 'é',
  gt: 'maior que',
  lt: 'menor que',
  is: 'é',
  between: 'entre',
  in: 'é uma de',
};

export const ACOES: Record<Acao['tipo'], string> = { route: 'Trocar a rota para', filter: 'Exigir das candidatas', prefer: 'Preferir as contas' };

export const CAPACIDADES_DA_REGRA: Record<string, string> = { tools: 'ferramentas', vision: 'visão', reasoning: 'raciocínio' };

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** O valor da condição como se lê no cartão (`nomes` traduz id de chave em nome). */
export function valorDaCondicao(c: Condicao, nomes: Map<string, string> = new Map()): string {
  switch (c.campo) {
    case 'client':
    case 'model':
    case 'endpoint':
      return c.valor;
    case 'input_tokens':
      return tokens(c.valor);
    case 'has_images':
      return c.valor ? 'sim' : 'não';
    case 'time': {
      const todos = c.valor.dias.length === 7;
      return `${c.valor.de}–${c.valor.ate}${todos ? '' : ` (${[...c.valor.dias].sort().map((d) => DIAS[d]).join(', ')})`}`;
    }
    case 'key':
      return c.valor.map((id) => nomes.get(id) ?? 'chave removida').join(', ');
    case 'key_budget':
      return `${c.valor}%`;
  }
}

export function valorDaAcao(a: Acao): string {
  if (a.tipo === 'route') return a.para;
  if (a.tipo === 'prefer') return a.seletor.join(', ');
  const partes = [a.capacidades.map((c) => CAPACIDADES_DA_REGRA[c] ?? c).join(', '), a.contextoMinimo === null ? '' : a.contextoMinimo === 'pedido' ? 'contexto que caiba o pedido' : `contexto ≥ ${tokens(a.contextoMinimo)}`].filter(Boolean);
  return partes.join(' e ') || 'nada';
}
