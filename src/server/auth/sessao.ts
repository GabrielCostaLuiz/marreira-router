// Sessão do painel nas telas do servidor. Uma leitura por requisição (React `cache`), e as telas pedem a permissão
// que precisam: o menu esconder um item não é proteção, quem protege é a tela.
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Papel } from '@/generated/prisma/client';
import { auth } from './index';
import { pode, type Permissao } from './papeis';
import { precisaDePrimeiroAcesso } from './primeiro-acesso';

export type UsuarioDoPainel = { id: string; nome: string; email: string; papel: Papel; doisFatores: boolean };

export const sessaoAtual = cache(async (): Promise<UsuarioDoPainel | null> => {
  const sessao = await auth().api.getSession({ headers: await headers() });
  if (!sessao) return null;
  const u = sessao.user as typeof sessao.user & { role?: string; twoFactorEnabled?: boolean | null };
  return { id: u.id, nome: u.name, email: u.email, papel: (u.role ?? 'viewer') as Papel, doisFatores: !!u.twoFactorEnabled };
});

/** Sem sessão: primeiro acesso (instância vazia) ou entrada. */
export async function exigirSessao(): Promise<UsuarioDoPainel> {
  const usuario = await sessaoAtual();
  if (usuario) return usuario;
  if (await precisaDePrimeiroAcesso()) redirect('/primeiro-acesso');
  redirect('/entrar');
}

/** Tela que o papel não alcança responde como inexistente (não revela o que há atrás). */
export async function exigirPermissao(permissao: Permissao): Promise<UsuarioDoPainel> {
  const usuario = await exigirSessao();
  if (!pode(usuario.papel, permissao)) notFound();
  return usuario;
}
