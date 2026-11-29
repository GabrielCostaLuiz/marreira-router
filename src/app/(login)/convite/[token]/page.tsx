import type { Metadata } from 'next';
import Link from 'next/link';
import { textosDoLogin } from '@/i18n/login';
import { textosDosPapeis } from '@/i18n/papeis';
import { textosDe } from '@/i18n/servidor';
import { conviteDoToken } from '@/server/painel/equipe';
import { FormularioDoConvite } from '../formulario';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosDoLogin)).convite.aba, robots: { index: false } };
}

/** Links gerados antes de 27/11/2026, com o token no caminho. Os novos usam `/convite#token=…` (`../page.tsx`). */
type Props = { params: Promise<{ token: string }> };

export default async function PaginaDoConvite({ params }: Props) {
  const { token } = await params;
  const convite = await conviteDoToken(token);
  if (!convite) {
    const t = (await textosDe(textosDoLogin)).convite;
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{t.rotulo}</span>
          <h2>{t.naoVale}</h2>
          <p>{t.venceu}</p>
        </header>
        <Link className="btn btn--block btn--lg" href="/entrar">
          {t.irParaAEntrada}
        </Link>
      </>
    );
  }
  const papel = (await textosDe(textosDosPapeis))[convite.papel];
  return <FormularioDoConvite token={token} nome={convite.nome} email={convite.email} papel={papel.rotulo} descricaoDoPapel={papel.descricao} />;
}
