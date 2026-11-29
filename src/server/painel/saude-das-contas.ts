// Saúde das contas no painel: circuito e espera de cada uma (estado vivo do proxy), a faixa das últimas 24 h em
// blocos de 30 min, latência e sucesso pelas tentativas reais, a latência por hora de um provedor e as últimas falhas.
// "Sem tráfego" é sem tráfego: o bloco não inventa saúde onde não houve tentativa.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import type { BlocoDeDisponibilidade } from '@/components/graficos';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { obterFoto } from '@/server/foto';

const DIA = 86_400_000;
const BLOCO_MS = 30 * 60_000;
const BLOCOS = 48;

/** O estado de um bloco pelas tentativas nele: só sucesso, sucesso com falha, só 429, só outra falha ou nada. */
export function estadoDoBloco(ok: number, cota: number, falhas: number): BlocoDeDisponibilidade {
  if (!ok && !falhas) return 'off';
  if (ok && !falhas) return 'ok';
  if (ok) return 'warn';
  return cota === falhas ? 'hold' : 'down';
}

export async function saudeDasContas(provedorDoGrafico: string | null, agora = Date.now()) {
  // Blocos alinhados ao relógio (meia hora cheia), o último termina no bloco atual.
  const fim = Math.ceil(agora / BLOCO_MS) * BLOCO_MS;
  const inicio = new Date(fim - BLOCOS * BLOCO_MS);
  const desde24h = new Date(agora - DIA);
  const [contas, porBloco, porConta, falhas, foto] = await Promise.all([
    db().account.findMany({ orderBy: [{ providerId: 'asc' }, { priority: 'asc' }], include: { provider: { select: { name: true } } } }),
    db().$queryRaw<Array<{ id: string; b: number; ok: bigint; cota: bigint; falhas: bigint }>>`
      SELECT a."accountId" AS id, floor(extract(epoch FROM (r.at - ${inicio}::timestamptz)) / 1800)::int AS b,
             count(*) FILTER (WHERE a.outcome = 'ok') AS ok,
             count(*) FILTER (WHERE a.outcome = 'failed' AND a.status = 429) AS cota,
             count(*) FILTER (WHERE a.outcome = 'failed') AS falhas
      FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId"
      WHERE r.at >= ${inicio} GROUP BY 1, 2`,
    db().$queryRaw<Array<{ id: string; ok: bigint; falhas: bigint; p50: number | null; p95: number | null }>>`
      SELECT a."accountId" AS id,
             count(*) FILTER (WHERE a.outcome = 'ok') AS ok,
             count(*) FILTER (WHERE a.outcome = 'failed') AS falhas,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY a."latencyMs") FILTER (WHERE a.outcome = 'ok') AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY a."latencyMs") FILTER (WHERE a.outcome = 'ok') AS p95
      FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId"
      WHERE r.at >= ${desde24h} GROUP BY 1`,
    db().requestAttempt.findMany({
      where: { outcome: 'failed', request: { at: { gte: desde24h } } },
      orderBy: { request: { at: 'desc' } },
      take: 12,
      select: { accountId: true, status: true, error: true, model: true, requestId: true, request: { select: { at: true } } },
    }),
    obterFoto(),
  ]);
  const vivo = estadoVivo().sobrepor(foto.foto, agora);
  const viva = new Map(vivo.contas.map((c) => [c.id, c]));
  const blocos = new Map<string, BlocoDeDisponibilidade[]>();
  for (const l of porBloco) {
    if (l.b < 0 || l.b >= BLOCOS) continue;
    const faixa = blocos.get(l.id) ?? Array<BlocoDeDisponibilidade>(BLOCOS).fill('off');
    faixa[l.b] = estadoDoBloco(Number(l.ok), Number(l.cota), Number(l.falhas));
    blocos.set(l.id, faixa);
  }
  const estatisticas = new Map(porConta.map((l) => [l.id, l]));
  const refs = new Map(contas.map((a) => [a.id, `${a.providerId}@${a.alias}`]));

  const linhas = contas.map((a) => {
    const v = viva.get(a.id);
    const e = estatisticas.get(a.id);
    const ok = Number(e?.ok ?? 0);
    const tentativas = ok + Number(e?.falhas ?? 0);
    return {
      id: a.id,
      ref: refs.get(a.id)!,
      provedorId: a.providerId,
      provedorNome: a.provider.name,
      status: v?.status ?? a.status,
      circuito: v?.circuito ?? a.circuit,
      cooldownAte: v ? v.cooldownAte : (a.cooldownUntil?.getTime() ?? null),
      esperasPorModelo: v?.esperasPorModelo ?? {},
      erro: v ? v.ultimoErro : a.lastError,
      blocos: blocos.get(a.id) ?? Array<BlocoDeDisponibilidade>(BLOCOS).fill('off'),
      p50: e?.p50 === null || e?.p50 === undefined ? null : Number(e.p50),
      p95: e?.p95 === null || e?.p95 === undefined ? null : Number(e.p95),
      sucesso: tentativas ? (ok / tentativas) * 100 : null,
      tentativas,
    };
  });

  const circuitos = { closed: 0, half: 0, open: 0 } as Record<string, number>;
  for (const l of linhas) circuitos[l.circuito] = (circuitos[l.circuito] ?? 0) + 1;

  // Latência por hora de um provedor (o escolhido na URL, ou o primeiro com tráfego).
  const comTrafego = [...new Set(linhas.filter((l) => l.p50 !== null).map((l) => l.provedorId))];
  const provedores = [...new Map(contas.map((a) => [a.providerId, a.provider.name])).entries()].map(([id, nome]) => ({ id, nome, comTrafego: comTrafego.includes(id) }));
  const escolhido = provedorDoGrafico && provedores.some((p) => p.id === provedorDoGrafico) ? provedorDoGrafico : (comTrafego[0] ?? null);
  const inicioHoras = new Date(Math.ceil(agora / 3_600_000) * 3_600_000 - DIA);
  const porHora = escolhido
    ? await db().$queryRaw<Array<{ h: number; p50: number | null; p95: number | null }>>`
        SELECT floor(extract(epoch FROM (r.at - ${inicioHoras}::timestamptz)) / 3600)::int AS h,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY a."latencyMs") AS p50,
               percentile_cont(0.95) WITHIN GROUP (ORDER BY a."latencyMs") AS p95
        FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId" JOIN "Account" ac ON ac.id = a."accountId"
        WHERE r.at >= ${inicioHoras} AND ac."providerId" = ${escolhido} AND a.outcome = 'ok' AND a."latencyMs" IS NOT NULL
        GROUP BY 1`
    : [];
  const horas = Array.from({ length: 24 }, (_, h) => {
    const l = porHora.find((x) => x.h === h);
    return { inicio: inicioHoras.getTime() + h * 3_600_000, p50: l?.p50 == null ? null : Number(l.p50), p95: l?.p95 == null ? null : Number(l.p95) };
  });

  const t = textosDoPainel[await idiomaDoPedido()];
  return {
    fuso: foto.configuracao.prefs.tz,
    esperaMaximaMin: foto.configuracao.defaults.cooldownMaxMin,
    inicioDosBlocos: inicio.getTime(),
    blocoMs: BLOCO_MS,
    circuitos,
    emEspera: linhas.filter((l) => l.status === 'cooldown').length,
    contas: linhas,
    provedores,
    provedorDoGrafico: escolhido,
    latenciaPorHora: horas,
    falhas: falhas.map((f) => ({ em: f.request.at.getTime(), conta: refs.get(f.accountId) ?? t.sumiu.conta, status: f.status, erro: f.error, modelo: f.model, requisicaoId: f.requestId })),
  };
}

export type SaudeDasContas = Awaited<ReturnType<typeof saudeDasContas>>;
