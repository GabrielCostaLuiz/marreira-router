// Roda uma vez quando o servidor sobe (não no build). Por enquanto: se a instância não tem usuário, imprime no log o
// token de primeiro acesso (sem senha padrão).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { anunciarPrimeiroAcesso } = await import('@/server/auth/primeiro-acesso');
  await anunciarPrimeiroAcesso();
}
