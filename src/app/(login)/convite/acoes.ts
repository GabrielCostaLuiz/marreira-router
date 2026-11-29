'use server';
// Aceitar o convite: cria a conta (a senha é de quem foi convidado; nome, e-mail e papel vêm do convite). A sessão abre
// pelo CLIENTE depois, como no primeiro acesso: o cookie gravado numa ação faria o Next renderizar a página de novo, e o
// convite, já usado, sumiria antes dos passos de proteção.
import { headers } from 'next/headers';
import { textosDoLogin } from '@/i18n/login';
import { textosDosPapeis } from '@/i18n/papeis';
import { textosDe } from '@/i18n/servidor';
import { logDaArea } from '@/lib/log';
import { DadoRecusado } from '@/server/auth/usuarios';
import { aceitarConvite, conviteDoToken } from '@/server/painel/equipe';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

const log = logDaArea('equipe');

export type Desfecho = { ok: true; email: string } | { ok: false; mensagem: string };

export type ConviteLido = { nome: string; email: string; papel: string; descricaoDoPapel: string };

/** O convite do link (`/convite#token=…`): o token vem do fragmento, que só o navegador lê. `null` = não vale mais. */
export async function acaoLerConvite(token: string): Promise<ConviteLido | null> {
  const convite = await conviteDoToken(String(token));
  if (!convite) return null;
  const papel = (await textosDe(textosDosPapeis))[convite.papel];
  return { nome: convite.nome, email: convite.email, papel: papel.rotulo, descricaoDoPapel: papel.descricao };
}

export async function acaoAceitarConvite(token: string, senha: string): Promise<Desfecho> {
  try {
    const r = await aceitarConvite({ token: String(token), senha: String(senha), ip: ipDoCliente(await headers(), saltosDeProxy()) });
    return { ok: true, email: r.email };
  } catch (erro) {
    const { recusas } = await textosDe(textosDoLogin);
    if (erro instanceof DadoRecusado) return { ok: false, mensagem: recusas[erro.codigo] };
    log.error({ erro: (erro as Error).message }, 'falha ao aceitar convite');
    return { ok: false, mensagem: recusas.falhaNoConvite };
  }
}
