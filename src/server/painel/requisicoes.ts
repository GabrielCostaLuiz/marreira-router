// Registro de requisições no painel: a lista com filtros (todos pela URL, para o link ser compartilhável) e o
// detalhe com as tentativas e o rastro da decisão. Só metadados: o conteúdo da conversa não é guardado.
import { esquemaCompressaoDoPedido } from '@/engine/esquemas';
import { z } from 'zod';
import type { PassoDoRastro } from '@/engine/tipos';
import type { Idioma } from '@/i18n/idioma';
import { textosDoPainel } from '@/i18n/painel';
import { textosDasRequisicoes } from '@/i18n/requisicoes';
import { idiomaDoPedido } from '@/i18n/servidor';
import { CODIGOS_DE_ENTREGA } from '@/lib/rotulos';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import type { Prisma } from '@/generated/prisma/client';

export const LIMITE_DA_LISTA = 120;

/** O nome de cada um é do dicionário da tela (`src/i18n/pt/requisicoes.ts`). */
export const FILTROS_DE_STATUS = ['todas', 'sucesso', 'desvio', 'bloqueadas', 'falharam'] as const;
export type FiltroDeStatus = (typeof FILTROS_DE_STATUS)[number];

export const esquemaFiltros = z.object({
  status: z.enum(FILTROS_DE_STATUS).catch('todas'),
  chave: z.string().max(80).catch(''),
  provedor: z.string().max(80).catch(''),
  q: z.string().trim().max(120).catch(''),
});
export type Filtros = z.infer<typeof esquemaFiltros>;

/** Lê os filtros da URL (`?status=&chave=&provedor=&q=`); valor estranho vira o padrão, nunca erro. */
export function filtrosDaUrl(params: Record<string, string | string[] | undefined>): Filtros {
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  return esquemaFiltros.parse({ status: um(params.status) || 'todas', chave: um(params.chave), provedor: um(params.provedor), q: um(params.q) });
}

type Contas = Map<string, { ref: string; provedorId: string }>;

async function mapaDeContas(): Promise<Contas> {
  const contas = await db().account.findMany({ select: { id: true, alias: true, providerId: true } });
  return new Map(contas.map((c) => [c.id, { ref: `${c.providerId}@${c.alias}`, provedorId: c.providerId }]));
}

async function onde(f: Filtros, contas: Contas): Promise<Prisma.RequestLogWhereInput> {
  const e: Prisma.RequestLogWhereInput[] = [];
  if (f.status === 'sucesso') e.push({ status: { gte: 200, lt: 300 } });
  if (f.status === 'desvio') e.push({ status: { gte: 200, lt: 300 }, attempts: { some: { outcome: 'failed' } } });
  // Bloqueio da política, não falha de entrega (ver ehBloqueioDaPolitica).
  if (f.status === 'bloqueadas') e.push({ blockReason: { not: null }, NOT: [{ blockReason: { startsWith: 'falha_' } }, { blockReason: { in: [...CODIGOS_DE_ENTREGA] } }] });
  if (f.status === 'falharam') e.push({ status: { gte: 500 } });
  if (f.chave) e.push({ keyId: f.chave });
  if (f.provedor) e.push({ servedAccountId: { in: [...contas].filter(([, c]) => c.provedorId === f.provedor).map(([id]) => id) } });
  if (f.q) {
    // "cc@principal" é a conta; o resto procura no id, no cliente e nos modelos.
    const conta = [...contas].find(([, c]) => c.ref === f.q.toLowerCase());
    e.push(
      conta
        ? { servedAccountId: conta[0] }
        : {
            OR: [
              { id: { contains: f.q, mode: 'insensitive' } },
              { clientName: { contains: f.q, mode: 'insensitive' } },
              { requestedModel: { contains: f.q, mode: 'insensitive' } },
              { servedModel: { contains: f.q, mode: 'insensitive' } },
            ],
          },
    );
  }
  return e.length ? { AND: e } : {};
}

const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));

export async function listarRequisicoes(f: Filtros) {
  const contas = await mapaDeContas();
  const where = await onde(f, contas);
  const [linhas, total, chaves, provedores, { configuracao }] = await Promise.all([
    db().requestLog.findMany({
      where,
      orderBy: { at: 'desc' },
      take: LIMITE_DA_LISTA,
      include: { _count: { select: { attempts: { where: { outcome: { not: 'skipped' } } } } } },
    }),
    db().requestLog.count({ where }),
    db().apiKey.findMany({ where: { rotatedFromId: null }, select: { id: true, name: true, status: true }, orderBy: { name: 'asc' } }),
    db().provider.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    obterFoto(),
  ]);
  const nomes = new Map(chaves.map((k) => [k.id, k.name]));
  const t = textosDoPainel[await idiomaDoPedido()];
  return {
    total,
    retencaoDias: configuracao.security.retentionDays,
    fuso: configuracao.prefs.tz,
    chaves,
    provedores: provedores.map((p) => ({ id: p.id, nome: p.name })),
    requisicoes: linhas.map((r) => ({
      id: r.id,
      em: r.at.getTime(),
      cliente: r.clientName ?? t.clienteDesconhecido,
      chave: r.keyId ? (nomes.get(r.keyId) ?? t.sumiu.chave) : t.semChave,
      pedido: r.requestedModel,
      conta: r.servedAccountId ? (contas.get(r.servedAccountId)?.ref ?? t.sumiu.conta) : null,
      modeloServido: r.servedModel,
      tentativas: r._count.attempts,
      entrada: r.inputTokens,
      saida: r.outputTokens,
      cache: r.cachedTokens,
      estimado: r.usageEstimated,
      custoUsd: num(r.costUsd),
      latenciaMs: r.latencyMs,
      status: r.status,
      motivoDoBloqueio: r.blockReason,
    })),
  };
}

export type RequisicaoNaLista = Awaited<ReturnType<typeof listarRequisicoes>>['requisicoes'][number];

export async function detalheDaRequisicao(id: string) {
  const r = await db().requestLog.findUnique({ where: { id }, include: { attempts: { orderBy: { position: 'asc' } } } });
  if (!r) return null;
  const [contas, chave] = await Promise.all([mapaDeContas(), r.keyId ? db().apiKey.findUnique({ where: { id: r.keyId }, select: { id: true, name: true, prefix: true, last4: true } }) : null]);
  const t = textosDoPainel[await idiomaDoPedido()];
  const ref = (contaId: string | null) => (contaId ? (contas.get(contaId)?.ref ?? t.sumiu.conta) : null);
  return {
    id: r.id,
    em: r.at.getTime(),
    chave: chave ? { id: chave.id, nome: chave.name, mascara: `${chave.prefix}…${chave.last4}` } : null,
    cliente: r.clientName,
    userAgent: r.userAgent,
    endpoint: r.endpoint,
    pedido: r.requestedModel,
    combo: r.comboId,
    seletor: r.selector,
    conta: ref(r.servedAccountId),
    modeloServido: r.servedModel,
    stream: r.stream,
    latenciaMs: r.latencyMs,
    primeiroTokenMs: r.ttftMs,
    entrada: r.inputTokens,
    saida: r.outputTokens,
    cache: r.cachedTokens,
    escritaDeCache: r.cacheWriteTokens,
    estimado: r.usageEstimated,
    /** O que o compressor fez (ou faria) neste pedido. */
    compressao: esquemaCompressaoDoPedido.safeParse(r.compression).data ?? null,
    custoUsd: num(r.costUsd),
    equivalenteUsd: num(r.equivUsd),
    status: r.status,
    motivoDoBloqueio: r.blockReason,
    rastro: (Array.isArray(r.trace) ? r.trace : []) as PassoDoRastro[],
    tentativas: r.attempts.map((a) => ({
      posicao: a.position,
      estagio: a.stageIndex,
      conta: ref(a.accountId),
      modelo: a.model,
      resultado: a.outcome as 'ok' | 'failed' | 'skipped',
      status: a.status,
      erro: a.error,
      latenciaMs: a.latencyMs,
    })),
  };
}

export type DetalheDaRequisicao = NonNullable<Awaited<ReturnType<typeof detalheDaRequisicao>>>;

// ─── CSV ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const LIMITE_DO_CSV = 10_000;

/**
 * Uma célula de CSV: entre aspas quando precisa, e com apóstrofo na frente do que uma planilha leria como fórmula
 * (=, +, -, @, tab, retorno). O nome do cliente vem do User-Agent, que qualquer um escreve.
 */
export function celulaCsv(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  let t = String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",;\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

/** As requisições dos filtros em CSV (até LIMITE_DO_CSV linhas, as mais recentes). */
export async function requisicoesEmCsv(f: Filtros, idioma: Idioma): Promise<string> {
  const t = textosDoPainel[idioma];
  const contas = await mapaDeContas();
  const [linhas, chaves] = await Promise.all([
    db().requestLog.findMany({
      where: await onde(f, contas),
      orderBy: { at: 'desc' },
      take: LIMITE_DO_CSV,
      include: { _count: { select: { attempts: { where: { outcome: { not: 'skipped' } } } } } },
    }),
    db().apiKey.findMany({ select: { id: true, name: true } }),
  ]);
  const nomes = new Map(chaves.map((k) => [k.id, k.name]));
  const corpo = linhas.map((r) =>
    [
      r.id,
      r.at.toISOString(),
      r.clientName,
      r.keyId ? (nomes.get(r.keyId) ?? r.keyId) : '',
      r.requestedModel,
      r.servedAccountId ? (contas.get(r.servedAccountId)?.ref ?? r.servedAccountId) : '',
      r.servedModel,
      r.status,
      r._count.attempts,
      r.inputTokens,
      r.outputTokens,
      r.cachedTokens,
      r.usageEstimated ? t.sim : t.nao,
      num(r.costUsd),
      r.latencyMs,
      r.blockReason,
      r.cacheWriteTokens,
      esquemaCompressaoDoPedido.safeParse(r.compression).data?.modo ?? '',
      r.savedTokens,
      num(r.savedEquivUsd),
    ]
      .map(celulaCsv)
      .join(','),
  );
  return [Object.values(textosDasRequisicoes[idioma].csv.colunas).join(','), ...corpo].join('\r\n') + '\r\n';
}
