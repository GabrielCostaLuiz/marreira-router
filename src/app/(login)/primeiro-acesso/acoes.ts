'use server';
// Ação do primeiro acesso: só cria o proprietário (com o token do log). A sessão abre pelo CLIENTE, numa chamada à
// API de login: se esta ação gravasse o cookie, o Next renderizaria a página de novo, ela veria que já existe usuário
// e redirecionaria, e o fluxo perderia os passos seguintes (códigos de recuperação e autenticador). Visto na tela.
import { headers } from 'next/headers';
import { logDaArea } from '@/lib/log';
import { criarProprietario } from '@/server/auth/primeiro-acesso';
import { DadoRecusado } from '@/server/auth/usuarios';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

const log = logDaArea('primeiro-acesso');

export type Desfecho = { ok: true } | { ok: false; mensagem: string };

export async function criarInstancia(dados: { token: string; nome: string; email: string; senha: string }): Promise<Desfecho> {
  try {
    await criarProprietario({ ...dados, ip: ipDoCliente(await headers(), saltosDeProxy()) });
    return { ok: true };
  } catch (erro) {
    if (erro instanceof DadoRecusado) return { ok: false, mensagem: erro.message };
    log.error({ erro: (erro as Error).message }, 'falha ao criar o proprietário');
    return { ok: false, mensagem: 'Falha interna ao criar a conta. Veja o log do servidor.' };
  }
}
