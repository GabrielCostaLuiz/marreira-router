'use server';
// Aceitar o convite: cria a conta (a senha é de quem foi convidado; nome, e-mail e papel vêm do convite). A sessão abre
// pelo CLIENTE depois, como no primeiro acesso: o cookie gravado numa ação faria o Next renderizar a página de novo, e o
// convite, já usado, sumiria antes dos passos de proteção.
import { headers } from 'next/headers';
import { logDaArea } from '@/lib/log';
import { DadoRecusado } from '@/server/auth/usuarios';
import { aceitarConvite } from '@/server/painel/equipe';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

const log = logDaArea('equipe');

export type Desfecho = { ok: true; email: string } | { ok: false; mensagem: string };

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
