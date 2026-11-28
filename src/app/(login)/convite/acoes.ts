'use server';
// Aceitar o convite: cria a conta (a senha é de quem foi convidado; nome, e-mail e papel vêm do convite). A sessão abre
// pelo CLIENTE depois, como no primeiro acesso: o cookie gravado numa ação faria o Next renderizar a página de novo, e o
// convite, já usado, sumiria antes dos passos de proteção.
import { headers } from 'next/headers';
import { logDaArea } from '@/lib/log';
import { DadoRecusado } from '@/server/auth/usuarios';
import { PAPEIS } from '@/server/auth/papeis';
import { aceitarConvite, conviteDoToken } from '@/server/painel/equipe';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

const log = logDaArea('equipe');

export type Desfecho = { ok: true; email: string } | { ok: false; mensagem: string };

export type ConviteLido = { nome: string; email: string; papel: string; descricaoDoPapel: string };

/** O convite do link (`/convite#token=…`): o token vem do fragmento, que só o navegador lê. `null` = não vale mais. */
export async function acaoLerConvite(token: string): Promise<ConviteLido | null> {
  const convite = await conviteDoToken(String(token));
  return convite ? { nome: convite.nome, email: convite.email, papel: PAPEIS[convite.papel].rotulo, descricaoDoPapel: PAPEIS[convite.papel].descricao } : null;
}

export async function acaoAceitarConvite(token: string, senha: string): Promise<Desfecho> {
  try {
    const r = await aceitarConvite({ token: String(token), senha: String(senha), ip: ipDoCliente(await headers(), saltosDeProxy()) });
    return { ok: true, email: r.email };
  } catch (erro) {
    if (erro instanceof DadoRecusado) return { ok: false, mensagem: erro.message };
    log.error({ erro: (erro as Error).message }, 'falha ao aceitar convite');
    return { ok: false, mensagem: 'Falha interna ao criar a conta. Tente de novo em instantes.' };
  }
}
