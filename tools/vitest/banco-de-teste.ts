// O banco dos testes `*.server.test.ts` é SEMPRE derivado do `DATABASE_URL` do desenvolvedor com o sufixo `_teste`
// (mrouter → mrouter_teste): os testes apagam tabelas e nunca podem encostar no banco de desenvolvimento.
export const SUFIXO_DE_TESTE = '_teste';

export function urlDoBancoDeTeste(urlDeDesenvolvimento: string): string {
  const url = new URL(urlDeDesenvolvimento);
  const nome = url.pathname.replace(/^\//, '');
  if (!nome) throw new Error('DATABASE_URL sem nome de banco: não dá para derivar o banco de teste.');
  url.pathname = `/${nome.endsWith(SUFIXO_DE_TESTE) ? nome : nome + SUFIXO_DE_TESTE}`;
  return url.toString();
}

export function nomeDoBanco(url: string): string {
  return new URL(url).pathname.replace(/^\//, '');
}
