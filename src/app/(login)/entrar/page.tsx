import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { destinoSeguro } from '@/lib/url';
import { auth } from '@/server/auth';
import { precisaDePrimeiroAcesso } from '@/server/auth/primeiro-acesso';
import { FormularioDeEntrada } from './formulario';

export const metadata: Metadata = { title: 'Entrar' };

export default async function PaginaDeEntrada({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  if (await precisaDePrimeiroAcesso()) redirect('/primeiro-acesso');
  const volta = destinoSeguro((await searchParams).volta);
  if (await auth().api.getSession({ headers: await headers() })) redirect(volta);
  return <FormularioDeEntrada volta={volta} />;
}
