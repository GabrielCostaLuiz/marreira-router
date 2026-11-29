'use server';
// Erro de render no NAVEGADOR não passa pelo servidor: sem isto, a tela quebrava e nada ficava no log. A fronteira de
// erro do painel (`error.tsx`) manda para cá o que viu. Só com sessão (não é um endereço aberto para encher o log) e
// com tudo cortado: mensagem de erro pode trazer um pedaço do que a pessoa digitou.
import { logDaArea } from '@/lib/log';
import { sessaoAtual } from '@/server/auth/sessao';

const log = logDaArea('painel');
const cortar = (texto: unknown, max: number) => (typeof texto === 'string' ? texto.slice(0, max) : null);

export async function registrarErroDaTela(erro: { caminho: string; mensagem: string; pilha: string | null; codigo: string | null }): Promise<void> {
  const usuario = await sessaoAtual();
  if (!usuario) return;
  log.error(
    { caminho: cortar(erro.caminho, 200), erro: cortar(erro.mensagem, 500), pilha: cortar(erro.pilha, 2000), codigo: cortar(erro.codigo, 80), usuario: usuario.id },
    'a tela quebrou no navegador',
  );
}
