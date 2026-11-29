// O que o servidor responde quando recusa uma ação do painel (`Recusa`, em `src/server/painel/acao.ts`). Cada entrada
// é um código: `throw new Recusa('poolNaoExiste')`. O `executar` monta o texto no idioma de quem pediu e devolve o
// código no desfecho; a `message` do erro fica em português, para o log e para os testes.
//
// `mensagem` é texto ou função dos parâmetros da recusa. Nome próprio (pool, combo, chave) chega como dado; a palavra
// que o acompanha ("combo", "chave") é escrita AQUI, nunca montada no servidor.

/** A lista "a, b e c" não muda entre os dois idiomas do painel; "; " separa itens que já têm vírgula. */
const lista = (itens: string[]) => itens.join('; ');

export const recusas = {
  // ── src/server/painel/acao.ts ──
  sessaoEncerrada: { titulo: 'Sessão encerrada', mensagem: 'Entre de novo no painel para continuar.' },
  semPermissao: { titulo: 'Sem permissão', mensagem: 'O seu papel não permite esta ação. Peça a um administrador.' },
  /** `problema` vem da validação (Zod), com o caminho do campo na frente quando há. */
  dadosInvalidos: { titulo: 'Dados inválidos', mensagem: (p: { problema: string | null }) => p.problema ?? 'confira o formulário' },
  falhaInterna: { titulo: 'Não foi possível concluir', mensagem: 'Falha interna. O detalhe ficou no log do servidor.' },

  // ── src/server/painel/erro-do-banco.ts ──
  bancoJaExiste: { titulo: 'Já existe', mensagem: 'Já existe um item com este nome ou identificador (outra pessoa pode ter criado agora há pouco). Recarregue a página e escolha outro.' },
  bancoNaoExisteMais: { titulo: 'Não existe mais', mensagem: 'Este item foi removido ou alterado por outra pessoa enquanto a tela estava aberta. Recarregue a página.' },
  bancoItemEmUso: { titulo: 'Item em uso', mensagem: 'O item citado não existe mais, ou este ainda é usado por outro. Recarregue a página e confira o que depende dele.' },
  bancoTenteDeNovo: { titulo: 'Tente de novo', mensagem: 'Outra alteração aconteceu ao mesmo tempo. Tente de novo.' },

  // ── src/server/painel/pools.ts ──
  poolContaSumiu: { titulo: 'Conta não encontrada', mensagem: 'Uma das contas escolhidas não existe mais. Recarregue a página e escolha de novo.' },
  poolNaoExiste: { titulo: 'Pool não encontrado', mensagem: 'Este pool não existe mais.' },
  poolEmUso: {
    titulo: 'Este pool está em uso',
    mensagem: (p: { combos: string[]; virtuais: string[]; chaves: string[] }) =>
      `O pool é usado por: ${lista([...p.combos.map((c) => `combo ${c}`), ...p.virtuais.map((v) => `modelo virtual ${v}`), ...p.chaves.map((k) => `chave "${k}"`)])}. Tire o pool de lá antes de excluir.`,
  },
};

export type TextosDasRecusas = typeof recusas;
