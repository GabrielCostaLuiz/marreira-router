import type { Metadata } from 'next';
import Link from 'next/link';
import { PAPEIS } from '@/server/auth/papeis';
import { conviteDoToken } from '@/server/painel/equipe';
import { FormularioDoConvite } from '../formulario';

export const metadata: Metadata = { title: 'Convite para a equipe', robots: { index: false } };

/** Links gerados antes de 27/11/2026, com o token no caminho. Os novos usam `/convite#token=…` (`../page.tsx`). */
type Props = { params: Promise<{ token: string }> };

export default async function PaginaDoConvite({ params }: Props) {
  const { token } = await params;
  const convite = await conviteDoToken(token);
  if (!convite) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Convite</span>
          <h2>Este convite não vale mais</h2>
          <p>Ele venceu, foi revogado ou já foi usado. Peça um link novo a quem convidou você.</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/entrar">
          Ir para a entrada
        </Link>
      </>
    );
  }
  return <FormularioDoConvite token={token} nome={convite.nome} email={convite.email} papel={PAPEIS[convite.papel].rotulo} descricaoDoPapel={PAPEIS[convite.papel].descricao} />;
}
