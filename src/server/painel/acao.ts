// O jeito único de uma ação do painel (server action) rodar: confere sessão e permissão NO SERVIDOR (o botão escondido
// não protege nada), dá à ação quem fez e de onde, e transforma qualquer saída num `Desfecho` que a tela mostra no
// modal. Recusa prevista (dado inválido, item que não existe) volta com o motivo; erro inesperado vai ao log e volta
// com uma mensagem genérica, sem vazar detalhe interno.
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import { logDaArea } from '@/lib/log';
import { pode, type Permissao } from '@/server/auth/papeis';
import { sessaoAtual, type UsuarioDoPainel } from '@/server/auth/sessao';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';
import { recusaDoBanco } from './erro-do-banco';

const log = logDaArea('painel');

export type Desfecho<T = undefined> = { ok: true; dados: T } | { ok: false; titulo?: string; mensagem: string };

/** Recusa prevista: a mensagem vai para a pessoa como está. */
export class Recusa extends Error {
  constructor(
    mensagem: string,
    readonly titulo?: string,
  ) {
    super(mensagem);
  }
}

export type Ator = UsuarioDoPainel & { ip: string | null };

export async function executar<T>(permissao: Permissao, fazer: (ator: Ator) => Promise<T>): Promise<Desfecho<T>> {
  const usuario = await sessaoAtual();
  if (!usuario) return { ok: false, titulo: 'Sessão encerrada', mensagem: 'Entre de novo no painel para continuar.' };
  if (!pode(usuario.papel, permissao)) return { ok: false, titulo: 'Sem permissão', mensagem: 'O seu papel não permite esta ação. Peça a um administrador.' };
  try {
    const ip = ipDoCliente(await headers(), saltosDeProxy());
    return { ok: true, dados: await fazer({ ...usuario, ip }) };
  } catch (erro) {
    if (erro instanceof Recusa) return { ok: false, titulo: erro.titulo, mensagem: erro.message };
    if (erro instanceof ZodError) {
      const problema = erro.issues[0];
      const onde = problema?.path.length ? `${problema.path.join('.')}: ` : '';
      return { ok: false, titulo: 'Dados inválidos', mensagem: `${onde}${problema?.message ?? 'confira o formulário'}` };
    }
    const doBanco = recusaDoBanco(erro);
    if (doBanco) {
      log.warn({ permissao, codigo: doBanco.codigo, erro: (erro as Error).message }, 'ação do painel recusada por uma restrição do banco');
      return { ok: false, titulo: doBanco.titulo, mensagem: doBanco.mensagem };
    }
    log.error({ permissao, erro: (erro as Error).message, pilha: (erro as Error).stack }, 'ação do painel falhou');
    return { ok: false, titulo: 'Não foi possível concluir', mensagem: 'Falha interna. O detalhe ficou no log do servidor.' };
  }
}
