// Provedores e contas no painel: o que a tela lista e as operações (conectar conta, provedor compatível, editar,
// pausar, religar, trocar a credencial, remover, ajustar o provedor). Credencial entra cifrada no cofre e nunca volta
// para a tela. Toda operação audita sem segredo, esquece os caches do proxy e redefine o estado vivo da conta, para
// valer na próxima requisição.
import { anexosDoModeloNoProvedor } from '@/server/anexos';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { esquemaAlvo, esquemaAlvosDoModeloVirtual, esquemaConfigDoProvedor, esquemaEscopoDaChave, esquemaEstrategia, esquemaPoliticaHerdavel, esquemaTempoLimiteS, type Estrategia } from '@/engine/esquemas';
import { logDaArea } from '@/lib/log';
import { auditar } from '@/server/auditoria';
import { completarCatalogoSemFalhar } from '@/server/catalogo';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { estrategiaDoBanco, estrategiaParaOBanco, invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { motivoDoDestino, problemaNaFormaDoDestino, problemaNoDestino, servicosDoProvedor } from '@/upstream';
import { catalogoDeProvedores, itemDoCatalogo, servicoDoModelo, type ItemDoCatalogo, type TipoDoProvedor } from '@/upstream/catalogo';
import { Recusa, type Ator } from './acao';
import { resetsNoPainel } from './resets';
import { regra } from './validacao';

const DIA = 86_400_000;
const log = logDaArea('painel');

// ─── Formulários ────────────────────────────────────────────────────────────────────────────────────────────────

export const esquemaApelido = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,23}$/, regra('apelido'));

const esquemaEtiquetas = z
  .array(z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,23}$/, regra('etiqueta')))
  .max(12, regra('etiquetasDemais', { max: 12 }))
  .transform((t) => [...new Set(t)]);

export const esquemaDadosDaConta = z.object({
  rotulo: z.string().trim().max(60, regra('ateCaracteres', { max: 60 })),
  etiquetas: esquemaEtiquetas,
  peso: z.number().int().min(0, regra('entre', { min: 0, max: 100 })).max(100, regra('entre', { min: 0, max: 100 })),
  tetoMensalUsd: z.number().min(0, regra('tetoNegativo')).max(1_000_000).nullable(),
  /** Pedidos ao mesmo tempo na conta; 0 = sem limite. */
  maxSimultaneas: z.number().int().min(0, regra('entre', { min: 0, max: 100 })).max(100, regra('entre', { min: 0, max: 100 })),
});
export type DadosDaConta = z.infer<typeof esquemaDadosDaConta>;

const urlHttp = z
  .url({ protocol: /^https?$/, error: regra('enderecoInvalido') })
  .superRefine((valor, ctx) => {
    const problema = problemaNaFormaDoDestino(valor);
    if (problema) ctx.addIssue({ code: 'custom', message: motivoDoDestino(problema, 'pt-BR'), params: { destino: problema } });
  });

/** O endereço que a pessoa digitou não pode levar o servidor para dentro dele mesmo (ver `src/upstream/destino.ts`). */
async function exigirDestinoPublico(url: string): Promise<void> {
  const problema = await problemaNoDestino(url);
  if (problema) throw new Recusa('enderecoInterno', { problema });
}

export const esquemaCredencial = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('chave'),
    valor: z.string().trim().min(8, regra('chaveInteira')).max(8192),
    /** O que o provedor pede além da chave (Cloudflare: o ID da conta, que entra no endereço). Vai nos dados do provedor. */
    idDaConta: z.string().trim().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(),
  }),
  z.object({ tipo: z.literal('servidor-local'), url: urlHttp }),
  z.object({ tipo: z.literal('sem-credencial') }),
]);
export type Credencial = z.infer<typeof esquemaCredencial>;

export const esquemaNovaConta = esquemaDadosDaConta.extend({ alias: esquemaApelido, credencial: esquemaCredencial });
export type NovaConta = z.infer<typeof esquemaNovaConta>;

export const FORMATOS_COMPATIVEIS = {
  'openai-chat': { rotulo: 'OpenAI (chat/completions)', upstream: (p: string) => `openai-compatible-chat-${p}` },
  'openai-responses': { rotulo: 'OpenAI (responses)', upstream: (p: string) => `openai-compatible-responses-${p}` },
  anthropic: { rotulo: 'Anthropic (messages)', upstream: (p: string) => `anthropic-compatible-${p}` },
} as const;

export const esquemaProvedorCompativel = z.object({
  prefixo: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]{1,15}$/, regra('prefixo')),
  nome: z.string().trim().min(1, regra('nomeDoProvedor')).max(60),
  formato: z.enum(['openai-chat', 'openai-responses', 'anthropic']),
  baseUrl: urlHttp,
  modelos: z.array(z.string().trim().min(1).max(120)).min(1, regra('aoMenosUmModelo')).max(200),
  conta: esquemaNovaConta.extend({
    credencial: z.discriminatedUnion('tipo', [esquemaCredencial.options[0], esquemaCredencial.options[2]]),
  }),
});
export type ProvedorCompativel = z.infer<typeof esquemaProvedorCompativel>;

export const esquemaAjustesDoProvedor = z.object({
  estrategia: esquemaEstrategia,
  sticky: z.boolean(),
  autoRoute: z.boolean(),
  timeoutS: esquemaTempoLimiteS,
  retries: z.number().int().min(0, regra('entre', { min: 0, max: 5 })).max(5, regra('entre', { min: 0, max: 5 })),
  /** Vazio vale: o provedor deixa o automático e atende só pedido com o prefixo explícito (`openrouter/<modelo>`). */
  modelos: z.array(z.string().trim().min(1).max(160)).max(500),
  /** Política de compressão do que vai às contas deste provedor. Ausente = fica como está. */
  compressao: esquemaPoliticaHerdavel.optional(),
});
export type AjustesDoProvedor = z.infer<typeof esquemaAjustesDoProvedor>;

// ─── Ajudantes ──────────────────────────────────────────────────────────────────────────────────────────────────

/** O que fica visível da credencial: nunca o valor. Vai na coluna `email` (a identificação exibida da conta). */
function identificacao(c: Credencial): string | null {
  if (c.tipo === 'chave') return `chave …${c.valor.slice(-4)}`;
  if (c.tipo === 'servidor-local') return c.url;
  return null;
}

/** Credencial no formato do motor do 9router (o que o cofre guarda). */
function paraOMotor(c: Credencial): Record<string, unknown> {
  if (c.tipo === 'chave') return { apiKey: c.valor, ...(c.idDaConta ? { providerSpecificData: { accountId: c.idDaConta } } : {}) };
  if (c.tipo === 'servidor-local') return { providerSpecificData: { baseUrl: c.url } };
  return {};
}

/** Credencial já no formato do motor (o login OAuth chega assim): o que o cofre guarda, o que aparece e quando expira. */
export type CredencialPronta = { motor: Record<string, unknown>; identificacao: string | null; expiraEm: Date | null; metodo: string };

function pronta(c: Credencial): CredencialPronta {
  return { motor: paraOMotor(c), identificacao: identificacao(c), expiraEm: null, metodo: c.tipo };
}

function mudouOEstado(contaId: string): void {
  estadoVivo().redefinir(contaId);
  invalidarFoto();
}

const refDaConta = (provedorId: string, alias: string) => `${provedorId}@${alias}`;

function resumoDaConta(c: { label: string; tags: string[]; weight: number; monthlyCapUsd: unknown; maxConcurrent: number; status: string }) {
  return { rotulo: c.label, etiquetas: c.tags, peso: c.weight, tetoMensalUsd: c.monthlyCapUsd === null ? null : Number(c.monthlyCapUsd), maxSimultaneas: c.maxConcurrent, status: c.status };
}

async function contaOuRecusa(id: string) {
  const conta = await db().account.findUnique({ where: { id }, include: { provider: true } });
  if (!conta) throw new Recusa('contaNaoExiste');
  return conta;
}

async function criarConta(provedorId: string, dados: Omit<NovaConta, 'credencial'>, credencial: CredencialPronta, ator: Ator, nomeDoProvedor: string) {
  const existe = await db().account.findUnique({ where: { providerId_alias: { providerId: provedorId, alias: dados.alias } } });
  if (existe) throw new Recusa('contaApelidoEmUso', { ref: refDaConta(provedorId, dados.alias) });
  const id = randomUUID();
  const { dados: credenciais, dataKeyId } = await cofre().cifrarCredencial(id, credencial.motor);
  const prioridade = (await db().account.count({ where: { providerId: provedorId } })) + 1;
  const conta = await db().account.create({
    data: {
      id,
      providerId: provedorId,
      alias: dados.alias,
      label: dados.rotulo || dados.alias,
      email: credencial.identificacao,
      tags: dados.etiquetas,
      weight: dados.peso,
      priority: prioridade,
      monthlyCapUsd: dados.tetoMensalUsd,
      maxConcurrent: dados.maxSimultaneas,
      credentials: Uint8Array.from(credenciais),
      dataKeyId,
      tokenExpiresAt: credencial.expiraEm,
    },
  });
  invalidarFoto();
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'conta.conectada',
    alvo: refDaConta(provedorId, conta.alias),
    detalhe: (t) => t.conta.conectada(nomeDoProvedor, credencial.metodo === 'oauth'),
    ip: ator.ip,
    depois: resumoDaConta(conta),
  });
  return { contaId: conta.id, provedorId, ref: refDaConta(provedorId, conta.alias) };
}

// ─── Operações ──────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * O provedor do catálogo no banco: o que já existe, ou um novo com o prefixo do catálogo e os padrões da instância.
 * Usado ao conectar a primeira conta e na importação do 9router (`ajustes` traz a estratégia e a lista de modelos de lá).
 */
export async function garantirProvedorDoCatalogo(item: ItemDoCatalogo, ator: Ator, ajustes: { estrategia?: Estrategia; modelos?: string[] } = {}) {
  const existente = await db().provider.findFirst({ where: { upstreamId: item.upstreamId } });
  if (existente) return { provedor: existente, criado: false };
  const ocupado = await db().provider.findUnique({ where: { id: item.prefixo } });
  if (ocupado) throw new Recusa('prefixoDoCatalogoEmUso', { prefixo: item.prefixo, provedor: ocupado.name });
  const { configuracao } = await obterFoto();
  const provedor = await db().provider.create({
    data: {
      id: item.prefixo,
      upstreamId: item.upstreamId,
      name: item.nome,
      kind: item.tipo,
      strategy: estrategiaParaOBanco(ajustes.estrategia ?? configuracao.defaults.strategy),
      timeoutS: configuracao.defaults.timeoutS,
      retries: configuracao.defaults.retries,
      // Kiro nasce fora do automático (termos do serviço), como no protótipo.
      autoRoute: item.upstreamId !== 'kiro',
      // Assinatura nasce com afinidade de sessão: trocar de conta no meio da sessão perde o cache de prompt do provedor.
      sticky: item.tipo === 'oauth',
      models: ajustes.modelos ?? item.modelos.map((m) => m.id),
    },
  });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'provedor.conectado', alvo: provedor.name, detalhe: (t) => t.provedor.prefixo(provedor.id), ip: ator.ip });
  // Os modelos dele entram no catálogo com o preço e o contexto do motor (custo, equivalente, contexto estourado).
  await completarCatalogoSemFalhar();
  return { provedor, criado: true };
}

/** Conecta uma conta de um provedor do catálogo; cria o provedor na primeira conta. */
export async function conectarConta(upstreamId: string, dados: NovaConta, ator: Ator) {
  const item = itemDoCatalogo(upstreamId);
  if (!item) throw new Recusa('provedorForaDoCatalogo');
  if (!item.metodos.includes(dados.credencial.tipo)) {
    if (!item.pendente && item.metodos.includes('oauth')) {
      throw new Recusa('provedorSoPorLogin', { nome: item.nome });
    }
    throw new Recusa('provedorNaoConectaAssim', { nome: item.nome, pendente: item.pendente });
  }
  if (dados.credencial.tipo === 'servidor-local') await exigirDestinoPublico(dados.credencial.url);
  const { provedor } = await garantirProvedorDoCatalogo(item, ator);
  return criarConta(provedor.id, dados, pronta(dados.credencial), ator, provedor.name);
}

/** Conta nova pelo login da assinatura (OAuth): a credencial vem pronta do motor; cria o provedor na primeira conta. */
export async function conectarContaPorLogin(upstreamId: string, dados: Omit<NovaConta, 'credencial'>, credencial: CredencialPronta, ator: Ator) {
  const item = itemDoCatalogo(upstreamId);
  if (!item?.metodos.includes('oauth')) throw new Recusa('provedorSemLoginDaConta');
  const { provedor } = await garantirProvedorDoCatalogo(item, ator);
  return criarConta(provedor.id, dados, credencial, ator, provedor.name);
}

/** Provedor próprio compatível com OpenAI ou Anthropic (endpoint que a pessoa informa), já com a primeira conta. */
export async function criarProvedorCompativel(dados: ProvedorCompativel, ator: Ator) {
  const usado = (await db().provider.findUnique({ where: { id: dados.prefixo } })) ?? catalogoDeProvedores().find((i) => i.prefixo === dados.prefixo);
  if (usado) throw new Recusa('prefixoEmUso', { prefixo: dados.prefixo, dono: 'name' in usado ? usado.name : usado.nome });
  await exigirDestinoPublico(dados.baseUrl);
  const provedor = await db().provider.create({
    data: {
      id: dados.prefixo,
      upstreamId: FORMATOS_COMPATIVEIS[dados.formato].upstream(dados.prefixo),
      name: dados.nome,
      kind: 'apikey',
      strategy: estrategiaParaOBanco((await obterFoto()).configuracao.defaults.strategy),
      models: [...new Set(dados.modelos)],
      config: { baseUrl: dados.baseUrl },
    },
  });
  // Provedor e conta nascem juntos: se a conta não puder ser criada (cofre, banco), o provedor é desfeito. Sem isso
  // ficava um provedor vazio ocupando o prefixo, e a segunda tentativa do mesmo formulário esbarrava em "Prefixo em
  // uso". A auditoria do provedor só é escrita depois que os dois existem.
  let conta: Awaited<ReturnType<typeof criarConta>>;
  try {
    conta = await criarConta(provedor.id, dados.conta, pronta(dados.conta.credencial), ator, provedor.name);
  } catch (erro) {
    await db()
      .provider.delete({ where: { id: provedor.id } })
      .catch((aoDesfazer: unknown) => log.error({ provedorId: provedor.id, erro: (aoDesfazer as Error).message }, 'não foi possível desfazer o provedor criado sem conta'));
    invalidarFoto();
    throw erro;
  }
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'provedor.criado',
    alvo: provedor.name,
    detalhe: (t) => t.provedor.compativel(FORMATOS_COMPATIVEIS[dados.formato].rotulo, dados.baseUrl),
    ip: ator.ip,
    depois: { prefixo: provedor.id, formato: dados.formato, baseUrl: dados.baseUrl, modelos: provedor.models },
  });
  await completarCatalogoSemFalhar();
  return conta;
}

/** Nova conta num provedor já conectado (o caminho do botão "Adicionar conta" do detalhe). */
export async function adicionarConta(provedorId: string, dados: NovaConta, ator: Ator) {
  const provedor = await db().provider.findUnique({ where: { id: provedorId } });
  if (!provedor) throw new Recusa('provedorNaoExiste');
  const item = itemDoCatalogo(provedor.upstreamId);
  if (item) return conectarConta(provedor.upstreamId, dados, ator);
  // Provedor compatível (fora do catálogo): chave ou nenhuma credencial.
  if (dados.credencial.tipo === 'servidor-local') throw new Recusa('credencialComEndereco');
  return criarConta(provedor.id, dados, pronta(dados.credencial), ator, provedor.name);
}

export async function editarConta(id: string, dados: DadosDaConta, ator: Ator) {
  const antes = await contaOuRecusa(id);
  const depois = await db().account.update({
    where: { id },
    data: { label: dados.rotulo || antes.alias, tags: dados.etiquetas, weight: dados.peso, monthlyCapUsd: dados.tetoMensalUsd, maxConcurrent: dados.maxSimultaneas },
  });
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.editada', alvo: refDaConta(antes.providerId, antes.alias), ip: ator.ip, antes: resumoDaConta(antes), depois: resumoDaConta(depois) });
}

/** Sobe ou desce uma posição na prioridade do provedor (vale para a estratégia Prioridade e como desempate). */
export async function moverConta(id: string, direcao: 'subir' | 'descer', ator: Ator) {
  const conta = await contaOuRecusa(id);
  const lista = await db().account.findMany({ where: { providerId: conta.providerId }, orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] });
  const i = lista.findIndex((c) => c.id === id);
  const j = direcao === 'subir' ? i - 1 : i + 1;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j]!, lista[i]!];
  await db().$transaction(lista.map((c, n) => db().account.update({ where: { id: c.id }, data: { priority: n + 1 } })));
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.prioridade', alvo: refDaConta(conta.providerId, conta.alias), detalhe: (t) => t.conta.posicao(j + 1, lista.length), ip: ator.ip });
}

export async function pausarConta(id: string, ator: Ator) {
  const conta = await contaOuRecusa(id);
  if (conta.status === 'paused') return;
  await db().account.update({ where: { id }, data: { status: 'paused' } });
  mudouOEstado(id);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.pausada', alvo: refDaConta(conta.providerId, conta.alias), ip: ator.ip, antes: { status: conta.status }, depois: { status: 'paused' } });
}

/** Volta a conta para a rota: retoma a pausada, tira da espera, fecha o circuito e limpa o último erro. */
export async function religarConta(id: string, ator: Ator) {
  const conta = await contaOuRecusa(id);
  await db().account.update({ where: { id }, data: { status: 'ok', circuit: 'closed', cooldownUntil: null, modelCooldowns: {}, lastError: null } });
  mudouOEstado(id);
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: conta.status === 'paused' ? 'conta.retomada' : 'conta.liberada',
    alvo: refDaConta(conta.providerId, conta.alias),
    ip: ator.ip,
    antes: { status: conta.status, circuito: conta.circuit, erro: conta.lastError },
    depois: { status: 'ok', circuito: 'closed' },
  });
}

/** Troca a chave de API (ou o endereço do servidor local) da conta. Tira a conta do erro: a credencial é nova. */
export async function trocarCredencial(id: string, credencial: Credencial, ator: Ator) {
  const conta = await contaOuRecusa(id);
  const item = itemDoCatalogo(conta.provider.upstreamId);
  const aceita = item ? item.metodos : (['chave', 'sem-credencial'] as const);
  if (!(aceita as readonly string[]).includes(credencial.tipo)) {
    throw new Recusa('credencialDeOutroTipo', { pendente: item?.pendente ?? null });
  }
  if (credencial.tipo === 'servidor-local') await exigirDestinoPublico(credencial.url);
  await gravarCredencialDaConta(conta, pronta(credencial), ator);
}

/** Entrar de novo na conta da assinatura (sessão expirada, conta pedindo login): troca o token, mantém tudo o mais. */
export async function trocarCredencialPorLogin(id: string, credencial: CredencialPronta, ator: Ator) {
  const conta = await contaOuRecusa(id);
  if (!itemDoCatalogo(conta.provider.upstreamId)?.metodos.includes('oauth')) throw new Recusa('contaSemLoginDaAssinatura');
  await gravarCredencialDaConta(conta, credencial, ator);
  return { contaId: conta.id, provedorId: conta.providerId, ref: refDaConta(conta.providerId, conta.alias) };
}

async function gravarCredencialDaConta(conta: Awaited<ReturnType<typeof contaOuRecusa>>, credencial: CredencialPronta, ator: Ator) {
  const { id } = conta;
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, credencial.motor);
  await db().account.update({
    where: { id },
    data: {
      credentials: Uint8Array.from(dados),
      dataKeyId,
      email: credencial.identificacao ?? conta.email,
      tokenExpiresAt: credencial.expiraEm,
      status: conta.status === 'paused' ? 'paused' : 'ok',
      circuit: 'closed',
      cooldownUntil: null,
      modelCooldowns: {},
      lastError: null,
    },
  });
  esquecerCredencial(id);
  mudouOEstado(id);
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.credencial-trocada', alvo: refDaConta(conta.providerId, conta.alias), detalhe: (t) => (credencial.metodo === 'oauth' ? t.conta.loginPelaConta : (credencial.identificacao ?? t.conta.semCredencial)), ip: ator.ip });
}

/**
 * Remove a conta do cofre e de tudo que a cita: chaves com contas escolhidas (se era a única do provedor, a chave
 * perde o acesso a ele, nunca ganha "todas"), pools (o banco apaga a participação) e combos/modelos virtuais. Um
 * estágio, alvo ou POOL que ficaria SEM conta recusa a remoção: virar "o provedor inteiro" ampliaria o acesso calado,
 * e pool vazio (que o formulário de pool nunca deixa gravar) deixaria sem rota o combo, o modelo virtual e a chave que
 * apontam para ele.
 */
export async function removerConta(id: string, ator: Ator) {
  const conta = await contaOuRecusa(id);
  const ref = refDaConta(conta.providerId, conta.alias);
  const [estagios, virtuais, chaves, pools, poolsSoComEla] = await Promise.all([
    db().comboStage.findMany(),
    db().virtualModel.findMany(),
    db().apiKey.findMany({ where: { status: 'active' } }),
    db().poolMember.count({ where: { accountId: id } }),
    db().pool.findMany({ where: { members: { some: { accountId: id }, every: { accountId: id } } }, select: { name: true }, orderBy: { name: 'asc' } }),
  ]);

  // Quem ficaria sem conta nenhuma: vai à recusa como dado (o texto é montado no idioma de quem pediu).
  const semConta = { pools: poolsSoComEla.map((p) => p.name), estagios: [] as Array<{ combo: string; estagio: number }>, virtuais: [] as string[] };
  const estagiosNovos: Array<{ id: string; target: object }> = [];
  for (const e of estagios) {
    const alvo = esquemaAlvo.safeParse(e.target);
    if (!alvo.success || alvo.data.type !== 'accounts' || !alvo.data.ids.includes(id)) continue;
    const ids = alvo.data.ids.filter((x) => x !== id);
    if (!ids.length) semConta.estagios.push({ combo: e.comboId, estagio: e.position + 1 });
    else estagiosNovos.push({ id: e.id, target: { type: 'accounts', ids } });
  }
  const virtuaisNovos: Array<{ id: string; targets: object[] }> = [];
  for (const v of virtuais) {
    const alvos = esquemaAlvosDoModeloVirtual.safeParse(v.targets);
    if (!alvos.success || !alvos.data.some((a) => a.type === 'accounts' && a.ids.includes(id))) continue;
    const novos = alvos.data.flatMap((a) => {
      if (a.type !== 'accounts' || !a.ids.includes(id)) return [a];
      const ids = a.ids.filter((x) => x !== id);
      return ids.length ? [{ type: 'accounts' as const, ids }] : [];
    });
    if (!novos.length) semConta.virtuais.push(v.id);
    else virtuaisNovos.push({ id: v.id, targets: novos });
  }
  if (semConta.pools.length + semConta.estagios.length + semConta.virtuais.length) throw new Recusa('contaAindaUsada', { ref, ...semConta });

  const chavesNovas: Array<{ id: string; scope: object }> = [];
  for (const k of chaves) {
    const escopo = esquemaEscopoDaChave.safeParse(k.scope);
    const noProvedor = escopo.success ? escopo.data.providers[conta.providerId] : undefined;
    if (!escopo.success || noProvedor?.mode !== 'selected' || !noProvedor.accounts.includes(id)) continue;
    const accounts = noProvedor.accounts.filter((x) => x !== id);
    const providers = { ...escopo.data.providers };
    if (accounts.length) providers[conta.providerId] = { mode: 'selected', accounts };
    else delete providers[conta.providerId];
    chavesNovas.push({ id: k.id, scope: { ...escopo.data, providers } });
  }

  await db().$transaction([
    ...estagiosNovos.map((e) => db().comboStage.update({ where: { id: e.id }, data: { target: e.target } })),
    ...virtuaisNovos.map((v) => db().virtualModel.update({ where: { id: v.id }, data: { targets: v.targets } })),
    ...chavesNovas.map((k) => db().apiKey.update({ where: { id: k.id }, data: { scope: k.scope } })),
    db().account.delete({ where: { id } }),
  ]);
  esquecerCredencial(id);
  esquecerChaves();
  estadoVivo().esquecer(id);
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.removida', alvo: ref, detalhe: (t) => t.conta.saiuDe(chavesNovas.length, pools, estagiosNovos.length + virtuaisNovos.length), ip: ator.ip, antes: resumoDaConta(conta) });
  return { ref, chaves: chavesNovas.length, pools, combos: estagiosNovos.length + virtuaisNovos.length };
}

const compressaoDe = (config: unknown) => esquemaConfigDoProvedor.shape.compressao.parse((config as { compressao?: unknown } | null)?.compressao);

export async function ajustarProvedor(id: string, dados: AjustesDoProvedor, ator: Ator) {
  const antes = await db().provider.findUnique({ where: { id } });
  if (!antes) throw new Recusa('provedorNaoExiste');
  const depois = await db().provider.update({
    where: { id },
    data: { strategy: estrategiaParaOBanco(dados.estrategia), sticky: dados.sticky, autoRoute: dados.autoRoute, timeoutS: dados.timeoutS, retries: dados.retries, models: [...new Set(dados.modelos)], ...(dados.compressao ? { config: { ...(antes.config as object), compressao: dados.compressao } } : {}) },
  });
  invalidarFoto();
  await completarCatalogoSemFalhar();
  const resumo = (p: typeof antes) => ({ estrategia: estrategiaDoBanco(p.strategy), sticky: p.sticky, autoRoute: p.autoRoute, timeoutS: p.timeoutS, retries: p.retries, modelos: p.models, compressao: compressaoDe(p.config) });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'provedor.ajustado', alvo: antes.name, ip: ator.ip, antes: resumo(antes), depois: resumo(depois) });
}

// ─── Leitura para as telas ──────────────────────────────────────────────────────────────────────────────────────

type Uso24h = Map<string, { requisicoes: number; tokens: number }>;

async function uso24h(contas: string[], agora: number): Promise<Uso24h> {
  if (!contas.length) return new Map();
  const linhas = await db().requestLog.groupBy({
    by: ['servedAccountId'],
    where: { servedAccountId: { in: contas }, at: { gte: new Date(agora - DIA) } },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true },
  });
  return new Map(
    linhas.map((l) => [l.servedAccountId!, { requisicoes: l._count._all, tokens: (l._sum.inputTokens ?? 0) + (l._sum.outputTokens ?? 0) }]),
  );
}

/** Estado das contas com o estado vivo do proxy por cima (o banco recebe as mudanças com atraso de até 0,5 s). */
async function estadoAtual(agora: number) {
  const vivo = estadoVivo().sobrepor((await obterFoto()).foto, agora);
  return { contas: new Map(vivo.contas.map((c) => [c.id, c])), estatisticas: vivo.estatisticas };
}

export type ResumoDoProvedor = Awaited<ReturnType<typeof listarProvedores>>[number];

export async function listarProvedores(agora = Date.now()) {
  const provedores = await db().provider.findMany({
    orderBy: { name: 'asc' },
    include: { accounts: { orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }], include: { quotas: { orderBy: { label: 'asc' } } } } },
  });
  const ids = provedores.flatMap((p) => p.accounts.map((a) => a.id));
  const [uso, vivo] = await Promise.all([uso24h(ids, agora), estadoAtual(agora)]);
  return provedores.map((p) => {
    const item = itemDoCatalogo(p.upstreamId);
    return {
      id: p.id,
      nome: p.name,
      tipo: p.kind as TipoDoProvedor,
      cor: item?.cor ?? null,
      estrategia: estrategiaDoBanco(p.strategy),
      sticky: p.sticky,
      autoRoute: p.autoRoute,
      contas: p.accounts.map((a) => {
        const v = vivo.contas.get(a.id);
        return {
          id: a.id,
          alias: a.alias,
          status: v?.status ?? a.status,
          circuito: v?.circuito ?? a.circuit,
          cooldownAte: v ? v.cooldownAte : (a.cooldownUntil?.getTime() ?? null),
          esperasPorModelo: v?.esperasPorModelo ?? {},
          cotas: a.quotas.map((q) => ({ rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt?.getTime() ?? null, usado: q.used, total: q.total })),
          ...(uso.get(a.id) ?? { requisicoes: 0, tokens: 0 }),
        };
      }),
    };
  });
}

export async function detalheDoProvedor(id: string, agora = Date.now()) {
  const p = await db().provider.findUnique({
    where: { id },
    include: { accounts: { orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }], include: { quotas: { orderBy: { label: 'asc' } } } } },
  });
  if (!p) return null;
  const item = itemDoCatalogo(p.upstreamId);
  const ids = p.accounts.map((a) => a.id);
  const [uso, vivo, latencias, modelosDoCatalogo] = await Promise.all([
    uso24h(ids, agora),
    estadoAtual(agora),
    ids.length
      ? db().$queryRaw<Array<{ id: string; p50: number | null; p95: number | null }>>`
          SELECT a."accountId" AS id,
                 percentile_cont(0.5) WITHIN GROUP (ORDER BY a."latencyMs") AS p50,
                 percentile_cont(0.95) WITHIN GROUP (ORDER BY a."latencyMs") AS p95
          FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId"
          WHERE r.at >= ${new Date(agora - DIA)} AND a."accountId" = ANY(${ids}) AND a.outcome = 'ok' AND a."latencyMs" IS NOT NULL
          GROUP BY a."accountId"`
      : Promise.resolve([]),
    db().model.findMany({ select: { id: true, name: true, contextTokens: true } }),
  ]);
  const lat = new Map(latencias.map((l) => [l.id, l]));
  const { foto: fotoAtual } = await obterFoto();
  const catalogoDeModelos = new Map(modelosDoCatalogo.map((m) => [m.id, m]));
  // O removido pela lixeira do cartão some daqui mesmo vindo do catálogo do motor (o buscador ainda o acha).
  const disponiveis = [...new Set([...(item?.modelos.map((m) => m.id) ?? []), ...p.models])].filter((m) => p.models.includes(m) || !p.hiddenModels.includes(m));
  const config = (p.config ?? {}) as { baseUrl?: unknown };
  return {
    id: p.id,
    nome: p.name,
    upstreamId: p.upstreamId,
    tipo: p.kind as TipoDoProvedor,
    cor: item?.cor ?? null,
    aviso: item?.aviso ?? null,
    compativel: !item,
    baseUrl: typeof config.baseUrl === 'string' ? config.baseUrl : null,
    metodos: item ? item.metodos : (['chave', 'sem-credencial'] as ItemDoCatalogo['metodos']),
    pendente: item?.pendente ?? null,
    estrategia: estrategiaDoBanco(p.strategy) as Estrategia,
    sticky: p.sticky,
    autoRoute: p.autoRoute,
    timeoutS: p.timeoutS,
    retries: p.retries,
    /** O que o provedor faz além de conversar e que o roteador atende (busca, imagem, fala…): a linha do cabeçalho. */
    servicos: servicosDoProvedor(p.upstreamId),
    /** Null = provedor só de mídia: o compressor não entra. */
    compressao: item?.soMidia ? null : compressaoDe(p.config),
    compressaoDaInstancia: (await obterFoto()).configuracao.compressao,
    modelos: disponiveis.map((m) => {
      const conhecido = catalogoDeModelos.get(m);
      return {
        id: m,
        nome: conhecido?.name ?? item?.modelos.find((x) => x.id === m)?.nome ?? m,
        contexto: conhecido?.contextTokens ?? null,
        /** O que este provedor recebe com este modelo. Provedor só de mídia não tem conversa para anexar. */
        anexos: item?.soMidia ? null : anexosDoModeloNoProvedor(fotoAtual, p.upstreamId, m),
        ligado: p.models.includes(m),
        /** Só em provedor só de mídia: fala ou transcrição. */
        servico: servicoDoModelo(p.upstreamId, m),
      };
    }),
    contas: p.accounts.map((a) => {
      const v = vivo.contas.get(a.id);
      const l = lat.get(a.id);
      return {
        id: a.id,
        alias: a.alias,
        rotulo: a.label,
        identificacao: a.email,
        plano: a.plan,
        etiquetas: a.tags,
        prioridade: a.priority,
        peso: a.weight,
        tetoMensalUsd: a.monthlyCapUsd === null ? null : Number(a.monthlyCapUsd),
        maxSimultaneas: a.maxConcurrent,
        status: v?.status ?? a.status,
        circuito: v?.circuito ?? a.circuit,
        cooldownAte: v ? v.cooldownAte : (a.cooldownUntil?.getTime() ?? null),
        esperasPorModelo: v?.esperasPorModelo ?? {},
        ultimoErro: v ? v.ultimoErro : a.lastError,
        tokenExpiraEm: a.tokenExpiresAt?.getTime() ?? null,
        ultimoUso: a.lastUsedAt?.getTime() ?? null,
        cotas: a.quotas.map((q) => ({ rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt?.getTime() ?? null, usado: q.used, total: q.total })),
        resets: resetsNoPainel(a, agora),
        p50: l?.p50 === null || l?.p50 === undefined ? null : Number(l.p50),
        p95: l?.p95 === null || l?.p95 === undefined ? null : Number(l.p95),
        ...(uso.get(a.id) ?? { requisicoes: 0, tokens: 0 }),
      };
    }),
  };
}

export type DetalheDoProvedor = NonNullable<Awaited<ReturnType<typeof detalheDoProvedor>>>;

/** O catálogo para o diálogo "Conectar provedor", com quantas contas de cada um já estão conectadas. */
export async function catalogoParaConectar() {
  const conectados = await db().provider.findMany({ select: { id: true, upstreamId: true, _count: { select: { accounts: true } } } });
  const porUpstream = new Map(conectados.map((p) => [p.upstreamId, p]));
  return catalogoDeProvedores().map((i) => ({
    ...i,
    modelos: i.modelos.length,
    conectado: porUpstream.get(i.upstreamId) ? { provedorId: porUpstream.get(i.upstreamId)!.id, contas: porUpstream.get(i.upstreamId)!._count.accounts } : null,
  }));
}

export type ItemParaConectar = Awaited<ReturnType<typeof catalogoParaConectar>>[number];
