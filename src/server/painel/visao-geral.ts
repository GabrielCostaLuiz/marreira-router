// Visão geral: os números do período (1 h, 24 h ou 7 dias) com a série de cada leitura, o que pede atenção agora, as
// cotas que acabam primeiro, quanto o roteador poupou e os últimos pedidos. Tudo do registro real e do estado vivo das
// contas; nada estimado por proporção.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { formatoDe } from '@/lib/formato';
import { CODIGOS_DE_ENTREGA, rotulosDe } from '@/lib/rotulos';
import { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { obterFoto } from '@/server/foto';
import { listarChaves } from './chaves';
import { filtrosDaUrl, listarRequisicoes } from './requisicoes';

/** Quanto cada período dura, em milissegundos (o nome dele é do dicionário da tela). */
export const PERIODOS = { '1h': 3_600_000, '24h': 86_400_000, '7d': 7 * 86_400_000 } as const;
export type Periodo = keyof typeof PERIODOS;
// `Object.hasOwn`, não `in`: `?periodo=constructor` passava no `in` (herdado de Object) e a página respondia 500.
export const periodoDaUrl = (v: unknown): Periodo => (typeof v === 'string' && Object.hasOwn(PERIODOS, v) ? (v as Periodo) : '24h');

const BALDES = 24;

type Totais = { total: bigint; ok: bigint; bloqueadas: bigint; p95: number | null; ttft: number | null; tokens: bigint | null; entrada: bigint | null; cache: bigint | null; custo: string | null; equiv: string | null; gravado: bigint | null; poupados: bigint | null; poupadosUsd: string | null; observados: string | null; observadosUsd: string | null };
type Balde = { i: number; total: bigint; ok: bigint; p95: number | null; tokens: bigint | null; custo: string | null };

export type Atencao = { lamp: 'stop' | 'hold' | 'caution' | 'info'; titulo: string; texto: string; href: string; acao: string };

export async function resumoDaVisaoGeral(periodo: Periodo, agora = Date.now()) {
  const idioma = await idiomaDoPedido();
  const t = textosDoPainel[idioma].atencao;
  const { daqui, dinheiro, pct } = formatoDe(idioma);
  const { janelaDeCota } = rotulosDe(idioma);
  const dur = PERIODOS[periodo];
  const inicio = new Date(agora - dur);
  const anterior = new Date(agora - 2 * dur);
  const passoS = dur / BALDES / 1000;
  const [[totais], [antes], baldes, [desvios], porTipo, contas, foto, chaves, recentes] = await Promise.all([
    db().$queryRaw<Totais[]>`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE status BETWEEN 200 AND 299) AS ok,
             count(*) FILTER (WHERE "blockReason" IS NOT NULL AND left("blockReason", 6) <> 'falha_' AND "blockReason" NOT IN (${Prisma.join([...CODIGOS_DE_ENTREGA])})) AS bloqueadas,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY "latencyMs") AS p95,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY "ttftMs") AS ttft,
             sum(coalesce("inputTokens", 0) + coalesce("outputTokens", 0)) AS tokens,
             sum(coalesce("inputTokens", 0)) AS entrada,
             sum(coalesce("cachedTokens", 0)) AS cache,
             sum("costUsd")::text AS custo,
             sum("equivUsd")::text AS equiv,
             sum(coalesce("cacheWriteTokens", 0)) AS gravado,
             sum(coalesce("savedTokens", 0)) AS poupados,
             sum("savedEquivUsd")::text AS "poupadosUsd",
             (sum((compression->>'tokens')::numeric) FILTER (WHERE compression->>'modo' = 'observar'))::text AS observados,
             (sum((compression->>'usd')::numeric) FILTER (WHERE compression->>'modo' = 'observar'))::text AS "observadosUsd"
      FROM "RequestLog" WHERE at >= ${inicio}`,
    db().$queryRaw<Array<{ total: bigint }>>`SELECT count(*) AS total FROM "RequestLog" WHERE at >= ${anterior} AND at < ${inicio}`,
    db().$queryRaw<Balde[]>`
      WITH b AS (SELECT generate_series(0, ${BALDES - 1}) AS i)
      SELECT b.i,
             count(r.id) AS total,
             count(r.id) FILTER (WHERE r.status BETWEEN 200 AND 299) AS ok,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY r."latencyMs") AS p95,
             sum(coalesce(r."inputTokens", 0) + coalesce(r."outputTokens", 0)) AS tokens,
             sum(r."costUsd")::text AS custo
      FROM b LEFT JOIN "RequestLog" r
        ON r.at >= ${inicio}::timestamptz + make_interval(secs => b.i * ${passoS}::double precision)
       AND r.at < ${inicio}::timestamptz + make_interval(secs => (b.i + 1) * ${passoS}::double precision)
      GROUP BY b.i ORDER BY b.i`,
    db().$queryRaw<Array<{ n: bigint }>>`
      SELECT count(DISTINCT r.id) AS n FROM "RequestLog" r JOIN "RequestAttempt" a ON a."requestId" = r.id
      WHERE r.at >= ${inicio} AND r.status BETWEEN 200 AND 299 AND a.outcome = 'failed'`,
    db().$queryRaw<Array<{ kind: string; equiv: string | null; custo: string | null }>>`
      SELECT p.kind, sum(r."equivUsd")::text AS equiv, sum(r."costUsd")::text AS custo
      FROM "RequestLog" r JOIN "Account" a ON a.id = r."servedAccountId" JOIN "Provider" p ON p.id = a."providerId"
      WHERE r.at >= ${inicio} GROUP BY p.kind`,
    db().account.findMany({ include: { quotas: true, provider: { select: { name: true } } } }),
    obterFoto(),
    listarChaves(agora),
    listarRequisicoes(filtrosDaUrl({})),
  ]);
  const vivo = estadoVivo().sobrepor(foto.foto, agora);
  const viva = new Map(vivo.contas.map((c) => [c.id, c]));
  const n = (v: bigint | number | string | null | undefined) => Number(v ?? 0);

  const total = n(totais?.total);
  const bloqueadas = n(totais?.bloqueadas);
  const entregaveis = total - bloqueadas;
  const sucesso = entregaveis ? (n(totais?.ok) / entregaveis) * 100 : null;

  // Estado de cada conta, com o estado vivo do proxy por cima.
  const estados = contas.map((a) => {
    const v = viva.get(a.id);
    const maxCota = a.quotas.reduce<{ rotulo: string; usadoPct: number; renovaEm: number | null } | null>(
      (m, q) => (!m || q.usedPct > m.usadoPct ? { rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt?.getTime() ?? null } : m),
      null,
    );
    return {
      id: a.id,
      ref: `${a.providerId}@${a.alias}`,
      provedorId: a.providerId,
      provedorNome: a.provider.name,
      plano: a.plan,
      status: v?.status ?? a.status,
      circuito: v?.circuito ?? a.circuit,
      cooldownAte: v ? v.cooldownAte : (a.cooldownUntil?.getTime() ?? null),
      esperasPorModelo: v?.esperasPorModelo ?? {},
      erro: v ? v.ultimoErro : a.lastError,
      tokenExpiraEm: a.tokenExpiresAt?.getTime() ?? null,
      cota: maxCota,
    };
  });
  const contagem = { ok: 0, warn: 0, cooldown: 0, error: 0, paused: 0 } as Record<string, number>;
  for (const e of estados) contagem[e.status] = (contagem[e.status] ?? 0) + 1;

  const atencao: Atencao[] = [];
  for (const e of estados) {
    const href = `/provedores/${e.provedorId}`;
    if (e.status === 'error') atencao.push({ lamp: 'stop', titulo: t.foraDaRota(e.ref), texto: e.erro ?? t.foraDaRotaTexto, href, acao: t.verConta });
    else if (e.status === 'cooldown') atencao.push({ lamp: 'hold', titulo: t.emEspera(e.ref), texto: t.emEsperaTexto(e.cooldownAte ? daqui(e.cooldownAte, agora) : null), href, acao: t.verConta });
    else if (e.status !== 'paused' && Object.keys(e.esperasPorModelo).length) {
      const [modelo, espera] = Object.entries(e.esperasPorModelo).sort((x, y) => x[1].ate - y[1].ate)[0]!;
      const n = Object.keys(e.esperasPorModelo).length;
      atencao.push({ lamp: 'hold', titulo: t.modelosEmEspera(e.ref, modelo, n), texto: t.modelosEmEsperaTexto(modelo, daqui(espera.ate, agora)), href, acao: t.verConta });
    } else if (e.status !== 'paused' && e.circuito === 'open') atencao.push({ lamp: 'stop', titulo: t.circuitoAberto(e.ref), texto: t.circuitoAbertoTexto, href, acao: t.verConta });
    else if (e.status !== 'paused' && e.cota && e.cota.usadoPct >= 85) {
      atencao.push({ lamp: 'caution', titulo: t.cota(e.ref, pct(e.cota.usadoPct)), texto: t.cotaTexto(janelaDeCota(e.cota.rotulo), e.cota.renovaEm ? daqui(e.cota.renovaEm, agora) : null), href, acao: t.verConta });
    }
    if (e.tokenExpiraEm && e.tokenExpiraEm > agora && e.tokenExpiraEm - agora < 3 * 86_400_000) {
      atencao.push({ lamp: 'caution', titulo: t.token(e.ref, daqui(e.tokenExpiraEm, agora)), texto: t.tokenTexto, href, acao: t.verConta });
    }
  }
  for (const k of chaves) {
    const teto = k.limites.budgetMonthUsd;
    if (k.status !== 'active' || !teto || k.gastoNoMesUsd / teto <= 0.5) continue;
    atencao.push({
      lamp: 'info',
      titulo: t.orcamento(k.nome, pct((k.gastoNoMesUsd / teto) * 100)),
      texto: `${t.orcamentoTexto(dinheiro(k.gastoNoMesUsd), dinheiro(teto))} ${k.limites.onBudget === 'downgrade' ? t.aoAtingirRebaixa : t.aoAtingirBloqueia}`,
      href: `/chaves/${k.id}`,
      acao: t.verChave,
    });
  }

  const ordem = ['stop', 'hold', 'caution', 'info'];
  atencao.sort((a, b) => ordem.indexOf(a.lamp) - ordem.indexOf(b.lamp));

  const equivDe = (tipos: string[]) => porTipo.filter((t) => tipos.includes(t.kind)).reduce((s, t) => s + n(t.equiv), 0);
  const entrada = n(totais?.entrada);

  return {
    periodo,
    fuso: foto.configuracao.prefs.tz,
    inicioMs: inicio.getTime(),
    passoMs: passoS * 1000,
    total,
    totalAnterior: n(antes?.total),
    sucesso,
    bloqueadas,
    desvios: n(desvios?.n),
    p95: totais?.p95 === null || totais?.p95 === undefined ? null : Number(totais.p95),
    primeiroToken: totais?.ttft === null || totais?.ttft === undefined ? null : Number(totais.ttft),
    tokens: n(totais?.tokens),
    cachePct: entrada ? (n(totais?.cache) / entrada) * 100 : null,
    cacheGravadoPct: entrada ? (n(totais?.gravado) / entrada) * 100 : null,
    /** Entrada que o compressor tirou (`aplicar`) e a que tiraria (`observar`), em tokens e US$. */
    compressor: {
      poupados: n(totais?.poupados),
      poupadosUsd: n(totais?.poupadosUsd),
      observados: n(totais?.observados),
      observadosUsd: n(totais?.observadosUsd),
    },
    custo: n(totais?.custo),
    equivalente: n(totais?.equiv),
    economia: [
      { fonte: 'assinatura' as const, valor: equivDe(['oauth']) },
      { fonte: 'gratis' as const, valor: equivDe(['free']) },
      { fonte: 'local' as const, valor: equivDe(['local']) },
    ],
    series: {
      requisicoes: baldes.map((b) => n(b.total)),
      sucesso: baldes.map((b) => (n(b.total) ? (n(b.ok) / n(b.total)) * 100 : 100)),
      p95: baldes.map((b) => (b.p95 === null ? 0 : Number(b.p95))),
      tokens: baldes.map((b) => n(b.tokens)),
      custo: baldes.map((b) => n(b.custo)),
    },
    contas: { total: estados.length, contagem },
    atencao,
    cotas: estados
      .filter((e) => e.cota && e.status !== 'paused')
      .sort((a, b) => b.cota!.usadoPct - a.cota!.usadoPct)
      .slice(0, 6),
    recentes: recentes.requisicoes.slice(0, 8),
  };
}

export type ResumoDaVisaoGeral = Awaited<ReturnType<typeof resumoDaVisaoGeral>>;
