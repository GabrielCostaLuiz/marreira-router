import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { textosDoLogin } from '@/i18n/login';
import { textosDe } from '@/i18n/servidor';
import { precisaDePrimeiroAcesso, tokenDePrimeiroAcesso } from '@/server/auth/primeiro-acesso';
import { FormularioDePrimeiroAcesso } from './formulario';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await textosDe(textosDoLogin)).primeiroAcesso.aba };
}

export default async function PaginaDePrimeiroAcesso() {
  if (!(await precisaDePrimeiroAcesso())) redirect('/entrar');
  // Garante que o token exista (e esteja no log) mesmo se o servidor subiu antes de o banco responder.
  tokenDePrimeiroAcesso();
  return <FormularioDePrimeiroAcesso />;
}
