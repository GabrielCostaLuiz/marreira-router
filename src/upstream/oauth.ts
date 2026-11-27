// Login das assinaturas (OAuth) pelo motor do 9router: ele sabe montar a URL de cada provedor (PKCE, escopos, client
// id), trocar o código pelo token e conduzir o código de dispositivo. Aqui fica só o que o painel precisa: qual fluxo
// cada provedor usa e as quatro chamadas, com as particularidades que o painel do 9router trata caso a caso
// (`OAuthModal.js` e `api/oauth/[provider]/[action]/route.js` da v0.5.123).
import { exchangeTokens, generateAuthData, getProvider, getProviderNames, pollForToken, requestDeviceCode } from '@/lib/oauth/providers/index.js';

/** `navegador`: abre o login numa aba e volta com um código. `dispositivo`: a pessoa digita um código no site do provedor. */
export type FluxoDoLogin = 'navegador' | 'dispositivo';

const FLUXOS: Record<string, FluxoDoLogin> = {
  authorization_code: 'navegador',
  authorization_code_pkce: 'navegador',
  device_code: 'dispositivo',
};

/**
 * Fluxos que o 9router conduz com peças próprias (servidor local na máquina do usuário, chave RSA, token colado do
 * app, campos extras de instância): ficam para depois, com o motivo no catálogo.
 */
const ESPECIAIS = new Set(['gitlab', 'trae', 'windsurf', 'zed', 'xai', 'cursor', 'kimchi', 'xiaomi-mimo']);

/** Retorno registrado no client id do Codex: a porta não é escolha nossa. */
const RETORNO_FIXO: Record<string, string> = { codex: 'http://localhost:1455/auth/callback' };

/** Código de dispositivo SEM PKCE no pedido do código (o resto manda o desafio). */
const DISPOSITIVO_SEM_PKCE = new Set(['github', 'kiro', 'kimi', 'kimi-coding', 'kilocode', 'codebuddy-cn', 'codebuddy-intl', 'qoder', 'qoder-cn', 'grok-cli', 'muse', 'glm', 'nous']);
/** Consulta do código de dispositivo SEM o verificador PKCE. */
const CONSULTA_SEM_PKCE = new Set(['github', 'kiro', 'kimi', 'kimi-coding', 'kilocode', 'codebuddy-cn', 'codebuddy-intl', 'glm', 'nous']);

const nomes = new Set(getProviderNames());

/** O fluxo de login que o painel sabe conduzir para este provedor do motor, ou null. */
export function fluxoDoLogin(upstreamId: string): FluxoDoLogin | null {
  if (!nomes.has(upstreamId) || ESPECIAIS.has(upstreamId)) return null;
  return FLUXOS[getProvider(upstreamId).flowType] ?? null;
}

/**
 * Para onde o provedor manda o navegador depois do login. Os client ids das assinaturas só aceitam `localhost`: com o
 * painel aberto na própria máquina, o retorno cai na rota `/callback` do Marreira Router e conclui sozinho; com o
 * painel num servidor, a página não abre e a pessoa cola o endereço (o mesmo jeito do 9router).
 */
export function retornoDoLogin(upstreamId: string, urlPublica: string): string {
  const fixo = RETORNO_FIXO[upstreamId];
  if (fixo) return fixo;
  const url = new URL(urlPublica);
  const porta = url.port || (url.protocol === 'https:' ? '443' : '80');
  return `http://localhost:${porta}/callback`;
}

export type InicioNoNavegador = { url: string; state: string; codeVerifier: string; retorno: string };

export async function prepararLoginNoNavegador(upstreamId: string, retorno: string): Promise<InicioNoNavegador> {
  const dados = await generateAuthData(upstreamId, retorno);
  if (!dados.authUrl) throw new Error(`o motor não montou a URL de login de ${upstreamId}`);
  return { url: dados.authUrl, state: dados.state, codeVerifier: dados.codeVerifier, retorno };
}

/** Tokens no formato do motor (`accessToken`, `refreshToken`, `expiresIn`, `email`, `providerSpecificData`…). */
export type TokensDoLogin = Record<string, unknown>;

export function trocarCodigoPorToken(upstreamId: string, codigo: string, inicio: Omit<InicioNoNavegador, 'url'>): Promise<TokensDoLogin> {
  return exchangeTokens(upstreamId, codigo, inicio.retorno, inicio.codeVerifier, inicio.state);
}

export type InicioDoDispositivo = {
  codigoDoUsuario: string;
  url: string;
  /** O que a consulta manda de volta ao provedor (código do dispositivo, verificador, dados extras da resposta). */
  consulta: { codigoDoDispositivo: string; codeVerifier: string | null; extras: Record<string, unknown> };
  intervaloS: number;
  expiraEmS: number;
};

export async function pedirCodigoDeDispositivo(upstreamId: string): Promise<InicioDoDispositivo> {
  const auth = await generateAuthData(upstreamId, null);
  const r = await requestDeviceCode(upstreamId, DISPOSITIVO_SEM_PKCE.has(upstreamId) ? undefined : auth.codeChallenge);
  const codeVerifier = (typeof r.codeVerifier === 'string' && r.codeVerifier) || auth.codeVerifier;
  // Kiro (cliente registrado), Qoder (id da máquina), Kimi (id do dispositivo), GLM e MiniMax devolvem campos `_*` que
  // a consulta precisa de volta.
  const extras: Record<string, unknown> = Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith('_')));
  if (upstreamId === 'qoder' || upstreamId === 'qoder-cn') extras._qoderVerifier = codeVerifier;
  const codigoDoDispositivo = String(r.device_code ?? r.user_code ?? '');
  const codigoDoUsuario = String(r.user_code ?? '');
  const url = String(r.verification_uri_complete ?? r.verification_uri ?? '');
  if (!codigoDoDispositivo || !url) throw new Error(`o provedor ${upstreamId} não devolveu código de dispositivo`);
  return {
    codigoDoUsuario,
    url,
    consulta: { codigoDoDispositivo, codeVerifier, extras },
    intervaloS: Number(r.interval) > 0 ? Number(r.interval) : 5,
    expiraEmS: Number(r.expires_in) > 0 ? Number(r.expires_in) : 900,
  };
}

export type ResultadoDaConsulta = { estado: 'pronto'; tokens: TokensDoLogin } | { estado: 'aguardando' } | { estado: 'falhou'; mensagem: string };

export async function consultarDispositivo(upstreamId: string, consulta: InicioDoDispositivo['consulta']): Promise<ResultadoDaConsulta> {
  const verificador = CONSULTA_SEM_PKCE.has(upstreamId) || upstreamId === 'kiro' ? null : consulta.codeVerifier;
  const r = await pollForToken(upstreamId, consulta.codigoDoDispositivo, verificador, consulta.extras);
  if (r.success && r.tokens) return { estado: 'pronto', tokens: r.tokens };
  const pendente = r.pending || r.error === 'authorization_pending' || r.error === 'slow_down';
  if (pendente && !r.fatal) return { estado: 'aguardando' };
  return { estado: 'falhou', mensagem: String(r.errorDescription || r.error || 'o provedor recusou o login') };
}
