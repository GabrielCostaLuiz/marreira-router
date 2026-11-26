import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { precisaDePrimeiroAcesso, tokenDePrimeiroAcesso } from '@/server/auth/primeiro-acesso';
import { FormularioDePrimeiroAcesso } from './formulario';

export const metadata: Metadata = { title: 'Configurar a instância' };

export default async function PaginaDePrimeiroAcesso() {
  if (!(await precisaDePrimeiroAcesso())) redirect('/entrar');
  // Garante que o token exista (e esteja no log) mesmo se o servidor subiu antes de o banco responder.
  tokenDePrimeiroAcesso();
  return <FormularioDePrimeiroAcesso />;
}
