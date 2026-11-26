// Fonte única da URL pública do painel e da API. Nenhum host é montado à mão em outro lugar: quem precisa de link
// absoluto (login, passkey, perfil de integração, primeiro acesso) chama `urlPublica()`.
const PADRAO = 'http://localhost:20140';

/** Origem pública, sem barra no fim (`MR_URL_PUBLICA`; em dev, http://localhost:20140). */
export function urlPublica(): string {
  const valor = (process.env.MR_URL_PUBLICA ?? PADRAO).trim().replace(/\/+$/, '');
  const url = new URL(valor);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`MR_URL_PUBLICA precisa ser http(s): ${valor}`);
  return url.origin;
}

/** Link absoluto para um caminho do app (`/primeiro-acesso`, `/v1`). */
export function linkPublico(caminho: string): string {
  return `${urlPublica()}${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
}

/**
 * Para onde voltar depois de entrar: só caminho interno do painel. `//host`, `/\host`, esquema e a API ficam de fora
 * (redirecionamento aberto é o jeito clássico de mandar a pessoa logada para um site falso).
 */
export function destinoSeguro(volta: string | null | undefined): string {
  if (!volta || !volta.startsWith('/') || volta.startsWith('//') || volta.startsWith('/\\') || /^\/(api|v1)(\/|$)/.test(volta)) return '/';
  return volta;
}
