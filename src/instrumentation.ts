// Roda uma vez quando o servidor sobe (não no build): se a instância não tem usuário, imprime no log o token de
// primeiro acesso (sem senha padrão), liga as tarefas de fundo (faxina do registro, renovação de tokens, sondagem) e
// prepara o desligamento (no SIGTERM: para as tarefas e grava o registro e o estado antes de sair).
//
// O teste do runtime é POSITIVO e envolve os imports de propósito. O Next compila este arquivo também para o runtime
// edge; com `if (… !== 'nodejs') return;` na frente, o webpack não descartava os imports de baixo e tentava empacotar o
// motor inteiro (child_process, fs, http2) para o edge: no `next dev` toda rota respondia 500.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { anunciarPrimeiroAcesso } = await import('@/server/auth/primeiro-acesso');
    await anunciarPrimeiroAcesso();
    const { iniciarTarefas } = await import('@/server/tarefas');
    iniciarTarefas();
    const { prepararDesligamento } = await import('@/server/desligamento');
    prepararDesligamento();
  }
}
