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
 * Link pronto do primeiro acesso: o token vai no FRAGMENTO (`#token=…`), que o navegador nunca manda ao servidor
 * (não cai em log de proxy). A tela lê o fragmento e preenche o campo sozinha.
 */
export function linkDePrimeiroAcesso(token: string): string {
  return `${linkPublico('/primeiro-acesso')}#token=${encodeURIComponent(token)}`;
}

/** Link do convite para a equipe: o token no FRAGMENTO, pelo mesmo motivo do primeiro acesso (não cai em log de proxy). */
export function linkDeConvite(token: string): string {
  return `${linkPublico('/convite')}#token=${encodeURIComponent(token)}`;
}

/** O token do fragmento de um link de primeiro acesso ou de convite (`#token=…`), ou null. */
export function tokenDoFragmento(fragmento: string): string | null {
  const valor = new URLSearchParams(fragmento.replace(/^#/, '')).get('token')?.trim();
  return valor && /^[A-Za-z0-9_-]{16,64}$/.test(valor) ? valor : null;
}

/**
 * Para onde voltar depois de entrar: só caminho interno do painel. `//host`, `/\host`, esquema e a API ficam de fora
 * (redirecionamento aberto é o jeito clássico de mandar a pessoa logada para um site falso).
 */
export function destinoSeguro(volta: string | null | undefined): string {
  if (!volta || !volta.startsWith('/') || volta.startsWith('//') || volta.startsWith('/\\') || /^\/(api|v1)(\/|$)/.test(volta)) return '/';
  return volta;
}

/** Filtros da tela de Requisições que viajam na URL (`?status=&chave=&provedor=&q=&id=`). */
export type FiltrosNaUrl = { status?: string; chave?: string; provedor?: string; q?: string; id?: string };

/** Caminho da tela de Requisições com os filtros: a fonte única desses links (lista, detalhe, CSV, tela de chave). */
export function urlDasRequisicoes(f: FiltrosNaUrl = {}, base: '/requisicoes' | '/requisicoes/csv' = '/requisicoes'): string {
  const p = new URLSearchParams();
  if (f.status && f.status !== 'todas') p.set('status', f.status);
  if (f.chave) p.set('chave', f.chave);
  if (f.provedor) p.set('provedor', f.provedor);
  if (f.q) p.set('q', f.q);
  if (f.id) p.set('id', f.id);
  const qs = p.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Requisição de teste do Simulador, na URL (`?chave=&modelo=&cliente=&tokens=&contas=&sessao=&ip=&imagem=1&pdf=1&audio=1&video=1`). */
export type SimulacaoNaUrl = { chave?: string; modelo?: string; cliente?: string; tokens?: number; contas?: string; sessao?: string; ip?: string; imagem?: boolean; pdf?: boolean; audio?: boolean; video?: boolean; schema?: boolean };

export type FiltrosDaAuditoriaNaUrl = { assunto?: string; pessoa?: string; antes?: string };

/** Aba Auditoria das Configurações (com os filtros) e o CSV dela: a fonte única desses links. */
export function urlDaAuditoria(f: FiltrosDaAuditoriaNaUrl = {}, base: '/configuracoes' | '/configuracoes/auditoria/csv' = '/configuracoes'): string {
  const p = new URLSearchParams();
  if (base === '/configuracoes') p.set('aba', 'auditoria');
  if (f.assunto) p.set('assunto', f.assunto);
  if (f.pessoa) p.set('pessoa', f.pessoa);
  if (f.antes) p.set('antes', f.antes);
  const q = p.toString();
  return q ? `${base}?${q}` : base;
}

/** Aba "Conversa de teste" do Simulador, já com a chave e o modelo (vindos da simulação, por exemplo). */
export function urlDaConversaDeTeste(c: { chave?: string; modelo?: string } = {}): string {
  const p = new URLSearchParams({ aba: 'conversa' });
  if (c.chave) p.set('chave', c.chave);
  if (c.modelo) p.set('modelo', c.modelo);
  return `/simulador?${p.toString()}`;
}

/** As abas de teste de mídia do Simulador (busca, imagem, vídeo): a fonte única desses links. */
export function urlDaAbaDeMidia(aba: 'busca' | 'imagem' | 'video'): string {
  return `/simulador?aba=${aba}`;
}

/** Caminho do Simulador com a requisição de teste: a fonte única desses links (formulário, exemplos, outras telas). */
export function urlDoSimulador(s: SimulacaoNaUrl = {}): string {
  const p = new URLSearchParams();
  if (s.chave) p.set('chave', s.chave);
  if (s.modelo) p.set('modelo', s.modelo);
  if (s.cliente) p.set('cliente', s.cliente);
  if (s.tokens !== undefined) p.set('tokens', String(s.tokens));
  if (s.contas) p.set('contas', s.contas);
  if (s.sessao) p.set('sessao', s.sessao);
  if (s.ip) p.set('ip', s.ip);
  if (s.imagem) p.set('imagem', '1');
  if (s.pdf) p.set('pdf', '1');
  if (s.audio) p.set('audio', '1');
  if (s.video) p.set('video', '1');
  if (s.schema) p.set('schema', '1');
  const q = p.toString();
  return q ? `/simulador?${q}` : '/simulador';
}
