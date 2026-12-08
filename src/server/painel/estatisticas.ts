// Estatísticas por período: a leitura ÚNICA das telas (Visão geral, provedor, rota da API, chave). Cada tela escolhe o
// `alvo` (tudo, um provedor, uma chave, uma rota) e os `detalhes` que quer (por conta, por modelo, por rota); o resto é daqui.
//
// Duas fontes, escolhidas pelo período (`fonteDoPeriodo`, `src/lib/periodos.ts`):
//   - `registro` (1 h, 24 h, 7 dias): o `RequestLog`, exato. A faxina o apaga depois da retenção, mas o painel exige ao
//     menos 7 dias, então estes períodos nunca leem um buraco;
//   - `resumo` (30 dias, 90 dias, tudo): o `StatsDaily`, um dia por linha, que a faxina não toca. A latência vem de um
//     histograma por dia (p95 APROXIMADO), o primeiro token é média (o resumo não guarda a mediana), e os dias em que o
//     registro detalhado já tinha sido apagado só têm pedidos, tokens e custo (`exato = false`): sucesso e latência contam
//     desde o primeiro dia exato, e o resultado diz qual (`exatoDesde`). Nunca zero no lugar de "não sei".
//
// As duas fontes devolvem a MESMA forma. `estatisticas.server.test.ts` prova que, sobre os mesmos pedidos, elas concordam.
import { Prisma } from '@/generated/prisma/client';
import { FAIXAS_DE_LATENCIA, histogramaVazio, percentilDoHistograma, somarHistogramas } from '@/lib/histograma';
import {
  DIAS_DO_PERIODO,
  DURACAO_DO_PERIODO,
  diasEntre,
  diasPorPonto,
  fonteDoPeriodo,
  somarDias,
  type FonteDoPeriodo,
  type Periodo,
  type PeriodoDeJanela,
} from '@/lib/periodos';
import { CODIGOS_DE_ENTREGA } from '@/lib/rotulos';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import { inicioDoDiaEDoMes } from '@/server/proxy/chave';

/** De quem são os números: da instância toda, de um provedor (pelas contas dele), de uma chave ou de uma rota da API. */
export type Alvo = { tipo: 'tudo' } | { tipo: 'provedor'; id: string } | { tipo: 'chave'; id: string } | { tipo: 'rota'; id: string };

/** Como quebrar o alvo: por conta que serviu, por modelo servido ou por rota da API. */
export type Detalhe = 'conta' | 'modelo' | 'rota';

export type LinhaDeDetalhe = {
  id: string;
  pedidos: number;
  /** Pedidos dos dias com registro detalhado: a base do sucesso (nos dias só do UsageDaily não há sucesso a medir). */
  exatos: number;
  ok: number;
  bloqueados: number;
  /** Tentativas que falharam NESTA conta, modelo ou rota, tenha o pedido terminado bem em outra ou não. */
  falhasDeTentativa: number;
  tokens: number;
  custo: number;
  p95: number | null;
  /** Em %, sem os bloqueados pela política; null quando não há pedido medido. */
  sucesso: number | null;
};

export type Estatisticas = {
  periodo: Periodo;
  fonte: FonteDoPeriodo;
  fuso: string;
  /** Início do primeiro ponto das séries (ms). Na série por dia é a meia-noite UTC do dia: formate com `noFuso('UTC').dia`. */
  inicioMs: number;
  passoMs: number;
  granularidade: 'hora' | 'dia';
  total: number;
  /** null = não há período anterior para comparar ("tudo"). */
  totalAnterior: number | null;
  ok: number;
  bloqueadas: number;
  /** Pedidos 2xx em que alguma tentativa falhou antes e outra conta atendeu. */
  desvios: number;
  falhasDeTentativa: number;
  /** Em %, sem os bloqueados pela política; null quando não há pedido medido. */
  sucesso: number | null;
  /**
   * Só no resumo, quando a janela tem dias em que o registro detalhado já tinha sido apagado (só pedidos, tokens e custo):
   * o primeiro dia ("AAAA-MM-DD") com sucesso e latência medidos. null = a janela toda é medida (ou não há dia medido: `semDetalhe`).
   */
  exatoDesde: string | null;
  /** A janela tem dias sem registro detalhado e nenhum com: sucesso e latência não existem neste período. */
  semDetalhe: boolean;
  p95: number | null;
  p95Aproximado: boolean;
  primeiroToken: number | null;
  primeiroTokenTipo: 'mediana' | 'media';
  tokens: number;
  entrada: number;
  cache: number;
  gravado: number;
  custo: number;
  equivalente: number;
  /** O compressor: o que ele tirou (`aplicar`) e o que tiraria (`observar`, só o registro detalhado guarda). */
  compressor: { poupados: number; poupadosUsd: number; observados: number; observadosUsd: number };
  /** Custo real e equivalente por tipo de provedor (oauth, free, local, apikey…): a economia da Visão geral. */
  porTipo: Array<{ tipo: string; equivalente: number; custo: number }>;
  series: { requisicoes: number[]; sucesso: number[]; p95: number[]; tokens: number[]; custo: number[] };
  detalhes: Partial<Record<Detalhe, LinhaDeDetalhe[]>>;
};

export type OpcoesDasEstatisticas = {
  agora?: number;
  detalhes?: Detalhe[];
  /** Só para teste: força a fonte (ex.: ler o `7d` do resumo para conferir contra o registro). */
  fonte?: FonteDoPeriodo;
};

const BALDES_DO_REGISTRO = 24;
const n = (v: bigint | number | string | null | undefined) => Number(v ?? 0);
const mediaOuNulo = (soma: number, quantos: number) => (quantos ? soma / quantos : null);
const porcento = (ok: number, base: number) => (base > 0 ? (ok / base) * 100 : null);

export async function estatisticas(periodo: Periodo, alvo: Alvo, opcoes: OpcoesDasEstatisticas = {}): Promise<Estatisticas> {
  const agora = opcoes.agora ?? Date.now();
  const fuso = (await obterFoto()).configuracao.prefs.tz;
  const detalhes = opcoes.detalhes ?? [];
  const fonte = opcoes.fonte ?? fonteDoPeriodo(periodo);
  return fonte === 'registro' ? doRegistro(periodo, alvo, agora, fuso, detalhes) : doResumo(periodo, alvo, agora, fuso, detalhes);
}

// ─── Registro (RequestLog): 1 h, 24 h e 7 dias ───────────────────────────────────────────────────────────────────────

/** Bloqueio pela política: não conta contra o sucesso (falha de entrega e falha do provedor, sim). */
const bloqueadaNoRegistro = () =>
  Prisma.sql`(r."blockReason" IS NOT NULL AND left(r."blockReason", 6) <> 'falha_' AND r."blockReason" NOT IN (${Prisma.join([...CODIGOS_DE_ENTREGA])}))`;

const doProvedor = (id: string) => Prisma.sql`SELECT id FROM "Account" WHERE "providerId" = ${id}`;

/** O filtro do alvo sobre `RequestLog r`. Provedor = pedidos que uma conta dele serviu. */
function filtroDoRegistro(alvo: Alvo): Prisma.Sql {
  switch (alvo.tipo) {
    case 'provedor':
      return Prisma.sql`AND r."servedAccountId" IN (${doProvedor(alvo.id)})`;
    case 'chave':
      return Prisma.sql`AND r."keyId" = ${alvo.id}`;
    case 'rota':
      return Prisma.sql`AND r.endpoint = ${alvo.id}`;
    default:
      return Prisma.empty;
  }
}

/** O filtro do alvo sobre as TENTATIVAS (`RequestAttempt a` + `RequestLog r`): o provedor vale pela conta tentada, não pela que serviu. */
function filtroDasTentativas(alvo: Alvo): Prisma.Sql {
  return alvo.tipo === 'provedor' ? Prisma.sql`AND a."accountId" IN (${doProvedor(alvo.id)})` : filtroDoRegistro(alvo);
}

type TotaisDoRegistro = {
  total: bigint;
  ok: bigint;
  bloqueadas: bigint;
  p95: number | null;
  ttft: number | null;
  tokens: bigint | null;
  entrada: bigint | null;
  cache: bigint | null;
  custo: string | null;
  equiv: string | null;
  gravado: bigint | null;
  poupados: bigint | null;
  poupadosUsd: string | null;
  observados: string | null;
  observadosUsd: string | null;
};
type BaldeDoRegistro = { i: number; total: bigint; ok: bigint; p95: number | null; tokens: bigint | null; custo: string | null };

/** A janela corrida de um período no registro. Só 1 h, 24 h e 7 dias chegam aqui; os de dias maiores só com a fonte forçada (teste). */
function duracaoNoRegistro(periodo: Periodo): number {
  if (periodo in DURACAO_DO_PERIODO) return DURACAO_DO_PERIODO[periodo as PeriodoDeJanela];
  if (periodo in DIAS_DO_PERIODO) return DIAS_DO_PERIODO[periodo as keyof typeof DIAS_DO_PERIODO] * 86_400_000;
  throw new Error('"tudo" nao tem janela no registro: so o resumo diario guarda o historico inteiro');
}

async function doRegistro(periodo: Periodo, alvo: Alvo, agora: number, fuso: string, detalhes: Detalhe[]): Promise<Estatisticas> {
  const dur = duracaoNoRegistro(periodo);
  const inicio = new Date(agora - dur);
  const anterior = new Date(agora - 2 * dur);
  const passoS = dur / BALDES_DO_REGISTRO / 1000;
  const filtro = filtroDoRegistro(alvo);
  const filtroT = filtroDasTentativas(alvo);
  const bloqueada = bloqueadaNoRegistro();

  const [[totais], [antes], baldes, [desvios], [tentativas], porTipo, ...porDetalhe] = await Promise.all([
    db().$queryRaw<TotaisDoRegistro[]>`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE r.status BETWEEN 200 AND 299) AS ok,
             count(*) FILTER (WHERE ${bloqueada}) AS bloqueadas,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY r."latencyMs") AS p95,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY r."ttftMs") AS ttft,
             sum(coalesce(r."inputTokens", 0) + coalesce(r."outputTokens", 0)) AS tokens,
             sum(coalesce(r."inputTokens", 0)) AS entrada,
             sum(coalesce(r."cachedTokens", 0)) AS cache,
             sum(r."costUsd")::text AS custo,
             sum(r."equivUsd")::text AS equiv,
             sum(coalesce(r."cacheWriteTokens", 0)) AS gravado,
             sum(coalesce(r."savedTokens", 0)) AS poupados,
             sum(r."savedEquivUsd")::text AS "poupadosUsd",
             (sum((r.compression->>'tokens')::numeric) FILTER (WHERE r.compression->>'modo' = 'observar'))::text AS observados,
             (sum((r.compression->>'usd')::numeric) FILTER (WHERE r.compression->>'modo' = 'observar'))::text AS "observadosUsd"
      FROM "RequestLog" r WHERE r.at >= ${inicio} ${filtro}`,
    db().$queryRaw<Array<{ total: bigint }>>`SELECT count(*) AS total FROM "RequestLog" r WHERE r.at >= ${anterior} AND r.at < ${inicio} ${filtro}`,
    db().$queryRaw<BaldeDoRegistro[]>`
      WITH b AS (SELECT generate_series(0, ${BALDES_DO_REGISTRO - 1}) AS i)
      SELECT b.i,
             count(r.id) AS total,
             count(r.id) FILTER (WHERE r.status BETWEEN 200 AND 299) AS ok,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY r."latencyMs") AS p95,
             sum(coalesce(r."inputTokens", 0) + coalesce(r."outputTokens", 0)) AS tokens,
             sum(r."costUsd")::text AS custo
      FROM b LEFT JOIN "RequestLog" r
        ON r.at >= ${inicio}::timestamptz + make_interval(secs => b.i * ${passoS}::double precision)
       AND r.at < ${inicio}::timestamptz + make_interval(secs => (b.i + 1) * ${passoS}::double precision)
       ${filtro}
      GROUP BY b.i ORDER BY b.i`,
    db().$queryRaw<Array<{ n: bigint }>>`
      SELECT count(DISTINCT r.id) AS n FROM "RequestLog" r JOIN "RequestAttempt" a ON a."requestId" = r.id
      WHERE r.at >= ${inicio} AND r.status BETWEEN 200 AND 299 AND a.outcome = 'failed' ${filtro}`,
    db().$queryRaw<Array<{ n: bigint }>>`
      SELECT count(*) AS n FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId"
      WHERE r.at >= ${inicio} AND a.outcome = 'failed' ${filtroT}`,
    db().$queryRaw<Array<{ kind: string; equiv: string | null; custo: string | null }>>`
      SELECT p.kind, sum(r."equivUsd")::text AS equiv, sum(r."costUsd")::text AS custo
      FROM "RequestLog" r JOIN "Account" a ON a.id = r."servedAccountId" JOIN "Provider" p ON p.id = a."providerId"
      WHERE r.at >= ${inicio} ${filtro} GROUP BY p.kind`,
    ...detalhes.map((d) => detalheDoRegistro(d, inicio, filtro, filtroT, bloqueada)),
  ]);

  const total = n(totais?.total);
  const bloqueadas = n(totais?.bloqueadas);
  const ok = n(totais?.ok);
  return {
    periodo,
    fonte: 'registro',
    fuso,
    inicioMs: inicio.getTime(),
    passoMs: passoS * 1000,
    granularidade: 'hora',
    total,
    totalAnterior: n(antes?.total),
    ok,
    bloqueadas,
    desvios: n(desvios?.n),
    falhasDeTentativa: n(tentativas?.n),
    sucesso: porcento(ok, total - bloqueadas),
    exatoDesde: null,
    semDetalhe: false,
    p95: totais?.p95 == null ? null : Number(totais.p95),
    p95Aproximado: false,
    primeiroToken: totais?.ttft == null ? null : Number(totais.ttft),
    primeiroTokenTipo: 'mediana',
    tokens: n(totais?.tokens),
    entrada: n(totais?.entrada),
    cache: n(totais?.cache),
    gravado: n(totais?.gravado),
    custo: n(totais?.custo),
    equivalente: n(totais?.equiv),
    compressor: { poupados: n(totais?.poupados), poupadosUsd: n(totais?.poupadosUsd), observados: n(totais?.observados), observadosUsd: n(totais?.observadosUsd) },
    porTipo: porTipo.map((t) => ({ tipo: t.kind, equivalente: n(t.equiv), custo: n(t.custo) })),
    series: {
      requisicoes: baldes.map((b) => n(b.total)),
      sucesso: baldes.map((b) => (n(b.total) ? (n(b.ok) / n(b.total)) * 100 : 100)),
      p95: baldes.map((b) => (b.p95 === null ? 0 : Number(b.p95))),
      tokens: baldes.map((b) => n(b.tokens)),
      custo: baldes.map((b) => n(b.custo)),
    },
    detalhes: Object.fromEntries(detalhes.map((d, i) => [d, porDetalhe[i]])),
  };
}

type LinhaBruta = { id: string; pedidos: bigint; ok: bigint; bloqueados: bigint; tokens: bigint | null; custo: string | null; p95: number | null };

/** A quebra do registro por conta, modelo ou rota. A coluna vem de um conjunto fechado: `Prisma.raw` só recebe literal nosso. */
async function detalheDoRegistro(d: Detalhe, inicio: Date, filtro: Prisma.Sql, filtroT: Prisma.Sql, bloqueada: Prisma.Sql): Promise<LinhaDeDetalhe[]> {
  const coluna = { conta: Prisma.raw('r."servedAccountId"'), modelo: Prisma.raw('r."servedModel"'), rota: Prisma.raw('r.endpoint') }[d];
  const colunaT = { conta: Prisma.raw('a."accountId"'), modelo: Prisma.raw('a.model'), rota: Prisma.raw('r.endpoint') }[d];
  const [linhas, falhas] = await Promise.all([
    db().$queryRaw<LinhaBruta[]>`
      SELECT ${coluna} AS id,
             count(*) AS pedidos,
             count(*) FILTER (WHERE r.status BETWEEN 200 AND 299) AS ok,
             count(*) FILTER (WHERE ${bloqueada}) AS bloqueados,
             sum(coalesce(r."inputTokens", 0) + coalesce(r."outputTokens", 0)) AS tokens,
             sum(r."costUsd")::text AS custo,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY r."latencyMs") AS p95
      FROM "RequestLog" r WHERE r.at >= ${inicio} AND ${coluna} IS NOT NULL ${filtro} GROUP BY ${coluna}`,
    db().$queryRaw<Array<{ id: string; falhas: bigint }>>`
      SELECT ${colunaT} AS id, count(*) AS falhas FROM "RequestAttempt" a JOIN "RequestLog" r ON r.id = a."requestId"
      WHERE r.at >= ${inicio} AND a.outcome = 'failed' AND ${colunaT} IS NOT NULL ${filtroT} GROUP BY ${colunaT}`,
  ]);
  const porId = new Map<string, LinhaDeDetalhe>();
  for (const l of linhas) {
    const pedidos = n(l.pedidos);
    const bloqueados = n(l.bloqueados);
    porId.set(l.id, { id: l.id, pedidos, exatos: pedidos, ok: n(l.ok), bloqueados, falhasDeTentativa: 0, tokens: n(l.tokens), custo: n(l.custo), p95: l.p95 === null ? null : Number(l.p95), sucesso: porcento(n(l.ok), pedidos - bloqueados) });
  }
  // Conta ou modelo que só teve tentativa falha (nunca serviu no período) também aparece: é justamente o que se quer ver.
  for (const f of falhas) {
    const linha = porId.get(f.id) ?? { id: f.id, pedidos: 0, exatos: 0, ok: 0, bloqueados: 0, falhasDeTentativa: 0, tokens: 0, custo: 0, p95: null, sucesso: null };
    linha.falhasDeTentativa = n(f.falhas);
    porId.set(f.id, linha);
  }
  return ordenar([...porId.values()]);
}

/** Mais pedidos primeiro; empate pela falha e depois pelo nome, para a lista não pular entre duas leituras. */
const ordenar = (linhas: LinhaDeDetalhe[]) => linhas.sort((a, b) => b.pedidos - a.pedidos || b.falhasDeTentativa - a.falhasDeTentativa || a.id.localeCompare(b.id));

// ─── Resumo diário (StatsDaily): 30 dias, 90 dias e tudo ─────────────────────────────────────────────────────────────

function filtroDoResumo(alvo: Alvo): Prisma.Sql {
  switch (alvo.tipo) {
    case 'provedor':
      return Prisma.sql`AND s."providerId" = ${alvo.id}`;
    case 'chave':
      return Prisma.sql`AND s."keyId" = ${alvo.id}`;
    case 'rota':
      return Prisma.sql`AND s.endpoint = ${alvo.id}`;
    default:
      return Prisma.empty;
  }
}

type TotaisDoResumo = {
  total: bigint;
  exatos: bigint;
  ok: bigint;
  bloqueadas: bigint;
  desvios: bigint;
  falhas: bigint;
  tokens: bigint | null;
  entrada: bigint | null;
  cache: bigint | null;
  gravado: bigint | null;
  custo: string | null;
  equiv: string | null;
  poupados: bigint | null;
  poupadosUsd: string | null;
  ttftSoma: bigint | null;
  ttftN: bigint | null;
};
type BaldeDoResumo = { i: number; total: bigint; exatos: bigint; ok: bigint; tokens: bigint | null; custo: string | null };
type FaixaDoResumo = { i: number; ord: bigint; v: bigint };

/** As faixas de latência somadas por grupo (o balde da série, ou a conta/modelo/rota do detalhe) → um histograma por grupo. */
function histogramasPor<K extends string | number>(linhas: Array<{ k: K; ord: bigint; v: bigint }>): Map<K, number[]> {
  const mapa = new Map<K, number[]>();
  for (const l of linhas) {
    const hist = mapa.get(l.k) ?? histogramaVazio();
    const faixa = Number(l.ord) - 1;
    if (faixa >= 0 && faixa < FAIXAS_DE_LATENCIA) hist[faixa] = (hist[faixa] ?? 0) + Number(l.v);
    mapa.set(l.k, hist);
  }
  return mapa;
}

async function doResumo(periodo: Periodo, alvo: Alvo, agora: number, fuso: string, detalhes: Detalhe[]): Promise<Estatisticas> {
  const hoje = inicioDoDiaEDoMes(agora, fuso).dia;
  const filtro = filtroDoResumo(alvo);

  // Os dias da janela. "Tudo" começa no primeiro dia que o alvo tem; os outros, N dias terminando hoje (hoje incluído).
  let dias: number;
  let primeiro: string;
  if (periodo === 'tudo') {
    const [linha] = await db().$queryRaw<Array<{ primeiro: string | null }>>`SELECT min(s.day)::text AS primeiro FROM "StatsDaily" s WHERE s.day <= ${hoje}::date ${filtro}`;
    primeiro = linha?.primeiro ?? hoje;
    dias = Math.max(1, diasEntre(primeiro, hoje) + 1);
  } else {
    // 1 h e 24 h não têm resumo por hora: forçadas, valem o dia de hoje.
    dias = periodo in DIAS_DO_PERIODO ? DIAS_DO_PERIODO[periodo as keyof typeof DIAS_DO_PERIODO] : 1;
    primeiro = somarDias(hoje, -(dias - 1));
  }
  const passo = diasPorPonto(dias);
  const baldes = Math.ceil(dias / passo);
  const temAnterior = periodo !== 'tudo';
  const janela = Prisma.sql`s.day >= ${primeiro}::date AND s.day <= ${hoje}::date`;
  // Cada `${}` vira um parâmetro ($n) diferente: a mesma expressão no SELECT e no GROUP BY NÃO seria a mesma para o Postgres.
  // Por isso o GROUP BY é por posição (`GROUP BY 1`).
  const bucket = Prisma.sql`((s.day - ${primeiro}::date) / ${passo}::int)`;

  const [[t], [antes], porBalde, faixasDosBaldes, porTipo, [cobertura], ...porDetalhe] = await Promise.all([
    db().$queryRaw<TotaisDoResumo[]>`
      SELECT coalesce(sum(s.requests), 0) AS total,
             coalesce(sum(s.requests) FILTER (WHERE s.exato), 0) AS exatos,
             coalesce(sum(s.ok), 0) AS ok,
             coalesce(sum(s.blocked), 0) AS bloqueadas,
             coalesce(sum(s.fallbacks), 0) AS desvios,
             coalesce(sum(s."attemptFailures"), 0) AS falhas,
             sum(s."inputTokens" + s."outputTokens") AS tokens,
             sum(s."inputTokens") AS entrada,
             sum(s."cachedTokens") AS cache,
             sum(s."cacheWriteTokens") AS gravado,
             sum(s."costUsd")::text AS custo,
             sum(s."equivUsd")::text AS equiv,
             sum(s."savedTokens") AS poupados,
             sum(s."savedEquivUsd")::text AS "poupadosUsd",
             sum(s."ttftSumMs") AS "ttftSoma",
             sum(s."ttftCount") AS "ttftN"
      FROM "StatsDaily" s WHERE ${janela} ${filtro}`,
    temAnterior
      ? db().$queryRaw<Array<{ total: bigint }>>`
          SELECT coalesce(sum(s.requests), 0) AS total FROM "StatsDaily" s
          WHERE s.day >= ${somarDias(primeiro, -dias)}::date AND s.day <= ${somarDias(primeiro, -1)}::date ${filtro}`
      : Promise.resolve([{ total: 0n }]),
    db().$queryRaw<BaldeDoResumo[]>`
      SELECT ${bucket} AS i,
             sum(s.requests) AS total,
             sum(s.requests) FILTER (WHERE s.exato) AS exatos,
             sum(s.ok) AS ok,
             sum(s."inputTokens" + s."outputTokens") AS tokens,
             sum(s."costUsd")::text AS custo
      FROM "StatsDaily" s WHERE ${janela} ${filtro} GROUP BY 1`,
    db().$queryRaw<FaixaDoResumo[]>`
      SELECT ${bucket} AS i, h.ord, sum(h.v) AS v
      FROM "StatsDaily" s, LATERAL unnest(s."latencyHist") WITH ORDINALITY AS h(v, ord)
      WHERE ${janela} ${filtro} GROUP BY 1, h.ord`,
    db().$queryRaw<Array<{ kind: string; equiv: string | null; custo: string | null }>>`
      SELECT p.kind, sum(s."equivUsd")::text AS equiv, sum(s."costUsd")::text AS custo
      FROM "StatsDaily" s JOIN "Provider" p ON p.id = s."providerId"
      WHERE ${janela} ${filtro} GROUP BY p.kind`,
    // A janela tem dias sem registro detalhado (linhas do UsageDaily)? E de que dia em diante ele existe? Da instância toda, não
    // do alvo: é a história do registro, que não depende de quem se olha. Instância nova (nada foi apagado) não tem nota.
    db().$queryRaw<Array<{ temInexato: boolean; desde: string | null }>>`
      SELECT coalesce(bool_or(NOT s.exato), false) AS "temInexato", min(s.day) FILTER (WHERE s.exato)::text AS desde
      FROM "StatsDaily" s WHERE ${janela}`,
    ...detalhes.map((d) => detalheDoResumo(d, janela, filtro)),
  ]);

  const total = n(t?.total);
  const exatos = n(t?.exatos);
  const bloqueadas = n(t?.bloqueadas);
  const ok = n(t?.ok);
  const temInexato = cobertura?.temInexato === true;
  const desde = cobertura?.desde ?? null;
  const histDosBaldes = histogramasPor(faixasDosBaldes.map((f) => ({ k: Number(f.i), ord: f.ord, v: f.v })));
  const histTotal = [...histDosBaldes.values()].reduce((soma, h) => somarHistogramas(soma, h), histogramaVazio());
  const balde = new Map(porBalde.map((b) => [Number(b.i), b]));
  const doBalde = <T>(f: (b: BaldeDoResumo | undefined, i: number) => T) => Array.from({ length: baldes }, (_, i) => f(balde.get(i), i));

  return {
    periodo,
    fonte: 'resumo',
    fuso,
    inicioMs: Date.parse(`${primeiro}T00:00:00Z`),
    passoMs: passo * 86_400_000,
    granularidade: 'dia',
    total,
    totalAnterior: temAnterior ? n(antes?.total) : null,
    ok,
    bloqueadas,
    desvios: n(t?.desvios),
    falhasDeTentativa: n(t?.falhas),
    sucesso: porcento(ok, exatos - bloqueadas),
    exatoDesde: temInexato ? desde : null,
    semDetalhe: temInexato && desde === null,
    p95: percentilDoHistograma(histTotal, 0.95),
    p95Aproximado: true,
    primeiroToken: mediaOuNulo(n(t?.ttftSoma), n(t?.ttftN)),
    primeiroTokenTipo: 'media',
    tokens: n(t?.tokens),
    entrada: n(t?.entrada),
    cache: n(t?.cache),
    gravado: n(t?.gravado),
    custo: n(t?.custo),
    equivalente: n(t?.equiv),
    // O "observar" só mora no JSON do registro detalhado: nos períodos longos fica o que foi aplicado.
    compressor: { poupados: n(t?.poupados), poupadosUsd: n(t?.poupadosUsd), observados: 0, observadosUsd: 0 },
    porTipo: porTipo.map((x) => ({ tipo: x.kind, equivalente: n(x.equiv), custo: n(x.custo) })),
    series: {
      requisicoes: doBalde((b) => n(b?.total)),
      sucesso: doBalde((b) => (n(b?.exatos) ? (n(b?.ok) / n(b?.exatos)) * 100 : 100)),
      p95: doBalde((_, i) => percentilDoHistograma(histDosBaldes.get(i), 0.95) ?? 0),
      tokens: doBalde((b) => n(b?.tokens)),
      custo: doBalde((b) => n(b?.custo)),
    },
    detalhes: Object.fromEntries(detalhes.map((d, i) => [d, porDetalhe[i]])),
  };
}

/** A quebra do resumo por conta, modelo ou rota. Por rota só valem os dias exatos (a linha do UsageDaily não sabe a rota). */
async function detalheDoResumo(d: Detalhe, janela: Prisma.Sql, filtro: Prisma.Sql): Promise<LinhaDeDetalhe[]> {
  const coluna = { conta: Prisma.raw('s."accountId"'), modelo: Prisma.raw('s.model'), rota: Prisma.raw('s.endpoint') }[d];
  const so = d === 'rota' ? Prisma.sql`AND s.exato` : Prisma.sql`AND ${coluna} <> ''`;
  const [linhas, faixas] = await Promise.all([
    db().$queryRaw<Array<{ id: string; pedidos: bigint; exatos: bigint; ok: bigint; bloqueados: bigint; falhas: bigint; tokens: bigint | null; custo: string | null }>>`
      SELECT ${coluna} AS id,
             coalesce(sum(s.requests), 0) AS pedidos,
             coalesce(sum(s.requests) FILTER (WHERE s.exato), 0) AS exatos,
             coalesce(sum(s.ok), 0) AS ok,
             coalesce(sum(s.blocked), 0) AS bloqueados,
             coalesce(sum(s."attemptFailures"), 0) AS falhas,
             sum(s."inputTokens" + s."outputTokens") AS tokens,
             sum(s."costUsd")::text AS custo
      FROM "StatsDaily" s WHERE ${janela} ${so} ${filtro} GROUP BY ${coluna}`,
    db().$queryRaw<Array<{ id: string; ord: bigint; v: bigint }>>`
      SELECT ${coluna} AS id, h.ord, sum(h.v) AS v
      FROM "StatsDaily" s, LATERAL unnest(s."latencyHist") WITH ORDINALITY AS h(v, ord)
      WHERE ${janela} ${so} ${filtro} GROUP BY ${coluna}, h.ord`,
  ]);
  const hist = histogramasPor(faixas.map((f) => ({ k: f.id, ord: f.ord, v: f.v })));
  return ordenar(
    linhas.map((l) => ({
      id: l.id,
      pedidos: n(l.pedidos),
      exatos: n(l.exatos),
      ok: n(l.ok),
      bloqueados: n(l.bloqueados),
      falhasDeTentativa: n(l.falhas),
      tokens: n(l.tokens),
      custo: n(l.custo),
      p95: percentilDoHistograma(hist.get(l.id), 0.95),
      sucesso: porcento(n(l.ok), n(l.exatos) - n(l.bloqueados)),
    })),
  );
}
