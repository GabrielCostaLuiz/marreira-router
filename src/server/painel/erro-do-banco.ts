// Erro do banco que tem causa conhecida e algo útil a dizer. As operações do painel conferem antes de gravar ("já
// existe", "não existe mais") e recusam com o motivo; entre a conferência e a gravação, outra pessoa (ou o duplo
// clique) pode chegar primeiro, e aí quem responde é a restrição do banco. Sem isto, a tela mostrava "Falha interna. O
// detalhe ficou no log do servidor." para uma situação que a pessoa resolve sozinha recarregando a página.

const CONHECIDOS: Record<string, { titulo: string; mensagem: string }> = {
  // Restrição de valor único (chave primária, nome, apelido).
  P2002: { titulo: 'Já existe', mensagem: 'Já existe um item com este nome ou identificador (outra pessoa pode ter criado agora há pouco). Recarregue a página e escolha outro.' },
  // Registro que a operação precisava e não achou.
  P2025: { titulo: 'Não existe mais', mensagem: 'Este item foi removido ou alterado por outra pessoa enquanto a tela estava aberta. Recarregue a página.' },
  // Chave estrangeira: o item aponta para outro que não existe, ou ainda é apontado por outro.
  P2003: { titulo: 'Item em uso', mensagem: 'O item citado não existe mais, ou este ainda é usado por outro. Recarregue a página e confira o que depende dele.' },
  // Conflito de escrita ou impasse entre duas transações.
  P2034: { titulo: 'Tente de novo', mensagem: 'Outra alteração aconteceu ao mesmo tempo. Tente de novo.' },
};

/** O que mostrar para um erro conhecido do Prisma (pelo código, sem depender da classe); `null` para o resto. */
export function recusaDoBanco(erro: unknown): { codigo: string; titulo: string; mensagem: string } | null {
  const codigo = typeof erro === 'object' && erro !== null && 'code' in erro && typeof erro.code === 'string' ? erro.code : null;
  const conhecido = codigo && Object.hasOwn(CONHECIDOS, codigo) ? CONHECIDOS[codigo] : undefined;
  return codigo && conhecido ? { codigo, ...conhecido } : null;
}
