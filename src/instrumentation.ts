// Roda uma vez quando o servidor sobe (não no build): se a instância não tem usuário, imprime no log o token de
// primeiro acesso (sem senha padrão), e liga as tarefas de fundo (faxina do registro, renovação de tokens, sondagem).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { anunciarPrimeiroAcesso } = await import('@/server/auth/primeiro-acesso');
  await anunciarPrimeiroAcesso();
  const { iniciarTarefas } = await import('@/server/tarefas');
  iniciarTarefas();
}
