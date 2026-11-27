// Login das assinaturas pelo painel (OAuth): começa, guarda o que o provedor vai pedir de volta e conclui gravando a
// conta no cofre. Dois fluxos (o motor do 9router faz a parte de cada provedor, `src/upstream/oauth.ts`):
//
//   navegador:   começar → a pessoa entra numa aba → o provedor manda o navegador para http://localhost:<porta>/callback
//                → com o painel na mesma máquina, a rota /callback conclui sozinha; num servidor, a pessoa cola o endereço.
//   dispositivo: começar → a pessoa digita o código no site do provedor → o painel consulta até o provedor liberar.
//
// O login em andamento fica em memória (um processo só nesta fase), 15 min, preso a quem começou. O `state` do OAuth é
// conferido na volta: endereço colado de outro login é recusado.
import { randomUUID } from 'node:crypto';
import { logDaArea } from '@/lib/log';
import { urlPublica } from '@/lib/url';
import { db } from '@/server/db';
import type { Ator } from '@/server/painel/acao';
import { Recusa } from '@/server/painel/acao';
import { conectarContaPorLogin, esquemaApelido, trocarCredencialPorLogin, type CredencialPronta } from '@/server/painel/provedores';
import {
  consultarDispositivo,
  fluxoDoLogin,
  pedirCodigoDeDispositivo,
  prepararLoginNoNavegador,
  retornoDoLogin,
  trocarCodigoPorToken,
  type InicioDoDispositivo,
  type TokensDoLogin,
} from '@/upstream';
import { itemDoCatalogo } from '@/upstream/catalogo';

const log = logDaArea('login-oauth');
const VALIDADE_MS = 15 * 60_000;

/** Para onde vai o login: conta nova (apelido opcional) ou entrar de novo numa conta existente. */
export type DestinoDoLogin = { tipo: 'nova'; alias: string; rotulo: string } | { tipo: 'conta'; contaId: string };

type Pendente = {
  id: string;
  upstreamId: string;
  atorId: string;
  destino: DestinoDoLogin;
  expiraEm: number;
} & ({ fluxo: 'navegador'; state: string; codeVerifier: string; retorno: string } | { fluxo: 'dispositivo'; consulta: InicioDoDispositivo['consulta'] });

/** Login concluído, guardado por 5 min: o modal que esperava (o retorno foi concluído pela rota /callback, em outra aba) fica sabendo. */
type Concluido = { atorId: string; resultado: LoginConcluido; ate: number };

const global = globalThis as typeof globalThis & { __mrLoginsOAuth?: Map<string, Pendente>; __mrLoginsConcluidos?: Map<string, Concluido> };
const pendentes = (global.__mrLoginsOAuth ??= new Map());
const concluidos = (global.__mrLoginsConcluidos ??= new Map());

function faxina(agora: number) {
  for (const [id, p] of pendentes) if (p.expiraEm <= agora) pendentes.delete(id);
  for (const [id, c] of concluidos) if (c.ate <= agora) concluidos.delete(id);
}

function concluir(p: Pendente, resultado: LoginConcluido): LoginConcluido {
  concluidos.set(p.id, { atorId: p.atorId, resultado, ate: Date.now() + 5 * 60_000 });
  return resultado;
}

function doAtor(id: string, ator: Ator, agora = Date.now()): Pendente {
  faxina(agora);
  const p = pendentes.get(id);
  if (!p || p.atorId !== ator.id) throw new Recusa('Este login expirou ou foi começado por outra pessoa. Comece de novo.', 'Login não encontrado');
  return p;
}

export type InicioDoLogin =
  | { id: string; fluxo: 'navegador'; url: string; retorno: string; voltaSozinho: boolean }
  | { id: string; fluxo: 'dispositivo'; url: string; codigo: string; intervaloS: number; expiraEmS: number };

export async function comecarLogin(upstreamId: string, destino: DestinoDoLogin, ator: Ator, agora = Date.now()): Promise<InicioDoLogin> {
  const item = itemDoCatalogo(upstreamId);
  const fluxo = fluxoDoLogin(upstreamId);
  if (!item?.metodos.includes('oauth') || !fluxo) throw new Recusa('Este provedor não conecta pelo login da conta.', 'Ainda não dá para conectar assim');
  if (destino.tipo === 'conta') {
    const conta = await db().account.findUnique({ where: { id: destino.contaId }, include: { provider: true } });
    if (!conta || conta.provider.upstreamId !== upstreamId) throw new Recusa('Esta conta não existe mais ou é de outro provedor.', 'Conta não encontrada');
  } else if (destino.alias) {
    esquemaApelido.parse(destino.alias);
  }
  faxina(agora);
  const id = randomUUID();
  const base = { id, upstreamId, atorId: ator.id, destino, expiraEm: agora + VALIDADE_MS };
  try {
    if (fluxo === 'dispositivo') {
      const d = await pedirCodigoDeDispositivo(upstreamId);
      pendentes.set(id, { ...base, fluxo, consulta: d.consulta, expiraEm: Math.min(base.expiraEm, agora + d.expiraEmS * 1000) });
      return { id, fluxo, url: d.url, codigo: d.codigoDoUsuario, intervaloS: d.intervaloS, expiraEmS: d.expiraEmS };
    }
    const n = await prepararLoginNoNavegador(upstreamId, retornoDoLogin(upstreamId, urlPublica()));
    pendentes.set(id, { ...base, fluxo, state: n.state, codeVerifier: n.codeVerifier, retorno: n.retorno });
    return { id, fluxo, url: n.url, retorno: n.retorno, voltaSozinho: n.retorno.startsWith(`${urlPublica()}/`) };
  } catch (erro) {
    log.warn({ upstreamId, erro: (erro as Error).message }, 'não foi possível começar o login');
    throw new Recusa(`${item.nome} não respondeu ao começar o login. Tente de novo em instantes.`, 'Login não começou');
  }
}

/** Código e `state` de um endereço colado (ou do código puro, que alguns provedores mostram na tela). */
export function lerRetorno(colado: string): { codigo: string | null; state: string | null; erro: string | null } {
  const texto = colado.trim();
  if (!texto) return { codigo: null, state: null, erro: null };
  if (!/^https?:\/\//i.test(texto)) {
    // `código#state` é o que a tela de código do Claude mostra.
    const [codigo, state] = texto.split('#');
    return { codigo: codigo || null, state: state || null, erro: null };
  }
  try {
    const url = new URL(texto);
    const p = url.searchParams;
    const fragmento = new URLSearchParams(url.hash.replace(/^#/, ''));
    return {
      codigo: p.get('code') ?? fragmento.get('code'),
      state: p.get('state') ?? fragmento.get('state'),
      erro: p.get('error_description') ?? p.get('error') ?? fragmento.get('error'),
    };
  } catch {
    return { codigo: null, state: null, erro: null };
  }
}

export type LoginConcluido = { contaId: string; provedorId: string; ref: string; nova: boolean };

/** Conclui o login de navegador com o endereço (ou o código) que a pessoa colou. */
export async function concluirComEndereco(id: string, colado: string, ator: Ator): Promise<LoginConcluido> {
  const p = doAtor(id, ator);
  if (p.fluxo !== 'navegador') throw new Recusa('Este login é por código de dispositivo: aguarde a confirmação no site do provedor.', 'Fluxo errado');
  const { codigo, state, erro } = lerRetorno(colado);
  if (erro) throw new Recusa(`O provedor recusou o login: ${erro}`, 'Login recusado');
  if (!codigo) throw new Recusa('Não achei o código nesse endereço. Cole o endereço inteiro da barra do navegador, depois do login.', 'Endereço sem código');
  if (state && state !== p.state) throw new Recusa('Esse endereço é de outro login (o state não confere). Comece de novo e cole o endereço deste.', 'Endereço de outro login');
  return trocarEGravar(p, codigo, ator);
}

/** A rota /callback: o provedor voltou direto para o painel (painel aberto na mesma máquina). */
export async function concluirPeloRetorno(params: URLSearchParams, ator: Ator): Promise<LoginConcluido> {
  faxina(Date.now());
  const erro = params.get('error_description') ?? params.get('error');
  if (erro) throw new Recusa(`O provedor recusou o login: ${erro}`, 'Login recusado');
  const state = params.get('state');
  const codigo = params.get('code');
  const p = [...pendentes.values()].find((x) => x.fluxo === 'navegador' && x.state === state && x.atorId === ator.id);
  if (!p || !codigo) throw new Recusa('Este retorno não é de um login em andamento neste painel. Comece de novo em Provedores.', 'Login não encontrado');
  return trocarEGravar(p, codigo, ator);
}

export type EstadoDoLogin = { estado: 'aguardando' } | ({ estado: 'pronto' } & LoginConcluido);

/**
 * Como está o login (o modal chama a cada poucos segundos). Dispositivo: pergunta ao provedor. Navegador: só diz se a
 * rota /callback já concluiu (painel na mesma máquina); no servidor, quem conclui é o endereço colado.
 */
export async function consultarLogin(id: string, ator: Ator): Promise<EstadoDoLogin> {
  faxina(Date.now());
  const feito = concluidos.get(id);
  if (feito && feito.atorId === ator.id) return { estado: 'pronto', ...feito.resultado };
  const p = doAtor(id, ator);
  if (p.fluxo === 'navegador') return { estado: 'aguardando' };
  const r = await consultarDispositivo(p.upstreamId, p.consulta);
  if (r.estado === 'aguardando') return r;
  pendentes.delete(p.id);
  if (r.estado === 'falhou') throw new Recusa(`O provedor recusou o login: ${r.mensagem}`, 'Login recusado');
  return { estado: 'pronto', ...concluir(p, await gravar(p, r.tokens, ator)) };
}

export function cancelarLogin(id: string, ator: Ator): void {
  const p = pendentes.get(id);
  if (p && p.atorId === ator.id) pendentes.delete(id);
}

async function trocarEGravar(p: Extract<Pendente, { fluxo: 'navegador' }>, codigo: string, ator: Ator): Promise<LoginConcluido> {
  pendentes.delete(p.id); // código de uso único: nem um segundo clique nem um retorno repetido reusam o login
  let tokens: TokensDoLogin;
  try {
    tokens = await trocarCodigoPorToken(p.upstreamId, codigo, { state: p.state, codeVerifier: p.codeVerifier, retorno: p.retorno });
  } catch (erro) {
    log.warn({ upstreamId: p.upstreamId, erro: (erro as Error).message }, 'troca do código pelo token falhou');
    throw new Recusa('O provedor não aceitou o código (ele vale uma vez e expira em minutos). Comece o login de novo.', 'Código recusado');
  }
  return concluir(p, await gravar(p, tokens, ator));
}

/** Tokens do motor → credencial do cofre (o que o motor espera ler na tentativa). */
export function credencialDoLogin(tokens: TokensDoLogin, agora = Date.now()): CredencialPronta {
  const { expiresIn, ...resto } = tokens;
  const expiraEm = typeof expiresIn === 'number' && expiresIn > 0 ? new Date(agora + expiresIn * 1000) : typeof resto.expiresAt === 'string' ? new Date(resto.expiresAt) : null;
  const psd = (resto.providerSpecificData ?? {}) as Record<string, unknown>;
  const identificacao = [resto.email, resto.displayName, psd.email, psd.login, psd.username].find((v): v is string => typeof v === 'string' && v.length > 0) ?? null;
  const valida = expiraEm && !Number.isNaN(expiraEm.getTime()) ? expiraEm : null;
  // lastRefreshAt: o token acabou de sair do provedor. Sem ele, o Codex conta o refresh token como velho (mais de 8 dias)
  // e gira na primeira requisição.
  const motor = { ...resto, ...(valida ? { expiresAt: valida.toISOString() } : {}), lastRefreshAt: new Date(agora).toISOString(), authType: 'oauth' };
  return { motor, identificacao, expiraEm: valida, metodo: 'oauth' };
}

/** Apelido livre no provedor: o informado, ou a parte antes do @ da conta, ou o prefixo; com -2, -3 se já existir. */
async function apelidoLivre(provedorId: string, pedido: string, identificacao: string | null): Promise<string> {
  if (pedido) return pedido;
  const base =
    (identificacao ?? '')
      .split('@')[0]!
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20) || 'conta';
  const valida = /^[a-z0-9]/.test(base) && base.length >= 2 ? base : `conta-${base}`.slice(0, 20);
  const usados = new Set((await db().account.findMany({ where: { providerId: provedorId }, select: { alias: true } })).map((a) => a.alias));
  if (!usados.has(valida)) return valida;
  for (let n = 2; ; n++) if (!usados.has(`${valida}-${n}`)) return `${valida}-${n}`;
}

async function gravar(p: Pendente, tokens: TokensDoLogin, ator: Ator): Promise<LoginConcluido> {
  const credencial = credencialDoLogin(tokens);
  if (!credencial.motor.accessToken && !credencial.motor.apiKey && !credencial.motor.refreshToken) {
    throw new Recusa('O provedor terminou o login sem devolver um token. Tente de novo.', 'Login sem token');
  }
  if (p.destino.tipo === 'conta') return { ...(await trocarCredencialPorLogin(p.destino.contaId, credencial, ator)), nova: false };
  const item = itemDoCatalogo(p.upstreamId);
  const existente = await db().provider.findFirst({ where: { upstreamId: p.upstreamId }, select: { id: true } });
  const alias = await apelidoLivre(existente?.id ?? item?.prefixo ?? p.upstreamId, p.destino.alias, credencial.identificacao);
  const r = await conectarContaPorLogin(p.upstreamId, { alias, rotulo: (p.destino.rotulo || credencial.identificacao || alias).slice(0, 60), etiquetas: [], peso: 100, tetoMensalUsd: null }, credencial, ator);
  return { ...r, nova: true };
}
