// Os 5 papéis do painel e o que cada um pode (fonte: `registry.roles` do protótipo). Fonte única: telas, ações do
// servidor e menu perguntam aqui; ninguém compara `role === 'admin'` solto.
import type { Papel } from '@/generated/prisma/client';
import { papeis } from '@/i18n/pt/papeis';

/**
 * Nome e descrição em pt-BR, para o que ainda não foi traduzido e para o que é gravado (auditoria). A tela usa o
 * dicionário (`textosDosPapeis`, de `src/i18n/papeis.ts`), no idioma de quem olha.
 */
export const PAPEIS: Record<Papel, { rotulo: string; descricao: string }> = papeis;

export const PERMISSOES = [
  'painel.ver',
  'requisicoes.ver',
  'requisicoes.conteudo',
  'contas.operar',
  'roteamento.editar',
  'chaves.gerenciar',
  'configuracoes.editar',
  'equipe.gerenciar',
  'cofre.gerenciar',
  'revenda.gerenciar',
  'instancia.excluir',
] as const;
export type Permissao = (typeof PERMISSOES)[number];

const DE: Record<Papel, readonly Permissao[]> = {
  owner: PERMISSOES,
  admin: ['painel.ver', 'requisicoes.ver', 'requisicoes.conteudo', 'contas.operar', 'roteamento.editar', 'chaves.gerenciar', 'configuracoes.editar', 'equipe.gerenciar', 'revenda.gerenciar'],
  finance: ['painel.ver', 'revenda.gerenciar'],
  operator: ['painel.ver', 'requisicoes.ver', 'requisicoes.conteudo', 'contas.operar'],
  viewer: ['painel.ver', 'requisicoes.ver'], // vê a lista de requisições, nunca o conteúdo
};

export function pode(papel: Papel | string | null | undefined, permissao: Permissao): boolean {
  // `Object.hasOwn`, não `in`: um papel que não existe (`constructor`) não pode chegar a `DE[papel].includes`.
  return !!papel && Object.hasOwn(DE, papel) && DE[papel as Papel].includes(permissao);
}
