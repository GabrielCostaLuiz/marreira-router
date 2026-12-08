// Registro das requisições em LOTE: a resposta ao cliente nunca espera o banco. A cada 1 s (ou 100 itens) grava
// RequestLog + RequestAttempt e soma o UsageDaily e o StatsDaily (upsert com incremento, atômico no Postgres).
import { randomUUID } from 'node:crypto';
import type { CompressaoDoPedido } from '@/engine/esquemas';
import type { PassoDoRastro } from '@/engine/tipos';
import { Prisma } from '@/generated/prisma/client';
import { faixaDe, histogramaVazio } from '@/lib/histograma';
import { logDaArea } from '@/lib/log';
import { ehBloqueioDaPolitica } from '@/lib/rotulos';
import { aceitoPeloBanco, db } from '@/server/db';
import { unicoNoProcesso } from '@/server/unico';
import { inicioDoDiaEDoMes } from './chave';
import type { UsoCobrado } from './pedido-http';

const log = logDaArea('registro');
const INTERVALO_MS = 1_000;
const LOTE_MAXIMO = 100;

export type Tentativa = {
  estagio: number;
  contaId: string;
  modelo: string;
  resultado: 'ok' | 'failed';
  status: number | null;
  erro: string | null;
  latenciaMs: number;
};

export type Registro = {
  id: string;
  em: Date;
  chaveId: string | null;
  cliente: string | null;
  userAgent: string | null;
  endpoint: string;
  modeloPedido: string;
  comboId: string | null;
  regraId: string | null;
  seletor: string | null;
  status: number;
  contaServidaId: string | null;
  modeloServido: string | null;
  stream: boolean;
  latenciaMs: number;
  primeiroTokenMs: number | null;
  /** null = o upstream não relatou (nunca zero no lugar de "não sei"). */
  uso: (UsoCobrado & { estimado: boolean }) | null;
  custoUsd: number | null;
  equivalenteUsd: number | null;
  motivoDoBloqueio: string | null;
  /** O que o compressor fez (ou faria). Null = desligado, ou o pedido não chegou a uma conta. */
  compressao: CompressaoDoPedido | null;
  rastro: PassoDoRastro[];
  tentativas: Tentativa[];
  fuso: string;
  /** IP do cliente (null quando desconhecido): vira o "último IP" da chave no painel. */
  ip: string | null;
};

export function novoIdDeRequisicao(): string {
  return `req_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

// Uma fila por processo (ver `unico.ts`): quem enfileira é o proxy, e quem manda gravar tudo no desligamento é a
// instrumentação, noutra cópia deste módulo. Com uma fila por cópia, o desligamento esvaziava a dele (vazia) e o último
// segundo de requisições do proxy se perdia a cada deploy.
const estado = unicoNoProcesso('registro', () => ({
  fila: [] as Registro[],
  temporizador: null as ReturnType<typeof setTimeout> | null,
  /** As gravações em fila, uma depois da outra: quem chama `descarregarRegistros` espera também o lote que já ia. */
  emSerie: Promise.resolve() as Promise<void>,
  /** No desligamento cada registro vai ao banco na hora: o lote de 1 s se perderia com a saída do processo. */
  imediato: false,
}));

export function gravarRegistroNaHora(ligado = true): void {
  estado.imediato = ligado;
}

export function registrar(r: Registro): void {
  // Nome do modelo e User-Agent vêm do cliente, a mensagem de erro vem do provedor: ver `aceitoPeloBanco`.
  estado.fila.push(aceitoPeloBanco(r));
  if (estado.imediato || estado.fila.length >= LOTE_MAXIMO) void descarregarRegistros();
  else estado.temporizador ??= setTimeout(() => void descarregarRegistros(), INTERVALO_MS);
}

/**
 * Grava o que estiver na fila. Chamado pelo temporizador, ao encher o lote e nos testes. Em série: sem isso, um lote
 * que o temporizador já estava gravando não era esperado, e quem chamava (o teste antes de limpar o banco, a contagem
 * da demonstração) seguia com parte do registro ainda a caminho.
 */
export function descarregarRegistros(): Promise<void> {
  estado.emSerie = estado.emSerie.then(gravarFila, gravarFila);
  return estado.emSerie;
}

async function gravarFila(): Promise<void> {
  if (estado.temporizador) clearTimeout(estado.temporizador);
  estado.temporizador = null;
  const lote = estado.fila;
  estado.fila = [];
  if (!lote.length) return;
  try {
    await db().$transaction(operacoes(lote));
  } catch (erro) {
    // O lote é uma transação só: um registro que o banco recusa levava junto os outros (até 99) e o consumo deles.
    // Grava um a um, e só o recusado se perde. Com o banco fora do ar todos falham: para nas 3 primeiras.
    let gravados = 0;
    const recusados: string[] = [];
    for (const r of lote.length > 1 ? lote : []) {
      try {
        await db().$transaction(operacoes([r]));
        gravados++;
      } catch (doRegistro) {
        recusados.push(r.id);
        log.error({ id: r.id, erro: (doRegistro as Error).message }, 'registro recusado pelo banco');
        if (!gravados && recusados.length >= 3) break;
      }
    }
    log.error({ erro: (erro as Error).message, lote: lote.length, perdidos: lote.length - gravados }, 'o lote de requisições falhou; gravado um a um');
  }
  await anotarUltimoUso(lote);
}

/** A economia que aconteceu: `observar` mede e não economiza. */
const economizado = (r: Registro) => (r.compressao?.modo === 'aplicar' && r.compressao.tokens ? { tokens: r.compressao.tokens, usd: r.compressao.usd } : null);

/** Uma linha do resumo diário (`StatsDaily`) ainda em memória: o que o lote soma nela. */
export type LinhaDoResumo = {
  dia: string;
  chaveId: string;
  contaId: string;
  modelo: string;
  rota: string;
  pedidos: number;
  ok: number;
  bloqueados: number;
  desvios: number;
  falhasDeTentativa: number;
  entrada: number;
  saida: number;
  cache: number;
  escritaDeCache: number;
  poupados: number;
  custoUsd: number;
  equivalenteUsd: number;
  poupadosUsd: number;
  latenciaSomaMs: number;
  latencia: number[];
  primeiroTokenSomaMs: number;
  primeiroTokenN: number;
};

/**
 * O que o lote soma no resumo diário, uma linha por (dia, chave, conta, modelo, rota). Entra TODO pedido, servido ou não
 * (conta e modelo ''), e cada tentativa com falha vira uma linha da conta tentada, só com `falhasDeTentativa`: é o que
 * dá ao provedor a taxa de falha dele, e não só a dos pedidos que ele acabou servindo. A classificação é a da Visão geral:
 * 2xx é sucesso, bloqueio da política sai da taxa, e o resto é falha (`pedidos - ok - bloqueados`).
 */
export function resumoDoLote(lote: readonly Registro[]): LinhaDoResumo[] {
  const linhas = new Map<string, LinhaDoResumo>();
  const linhaDe = (dia: string, chaveId: string, contaId: string, modelo: string, rota: string): LinhaDoResumo => {
    const chave = JSON.stringify([dia, chaveId, contaId, modelo, rota]);
    let linha = linhas.get(chave);
    if (!linha) {
      linha = {
        dia, chaveId, contaId, modelo, rota,
        pedidos: 0, ok: 0, bloqueados: 0, desvios: 0, falhasDeTentativa: 0,
        entrada: 0, saida: 0, cache: 0, escritaDeCache: 0, poupados: 0,
        custoUsd: 0, equivalenteUsd: 0, poupadosUsd: 0,
        latenciaSomaMs: 0, latencia: histogramaVazio(), primeiroTokenSomaMs: 0, primeiroTokenN: 0,
      };
      linhas.set(chave, linha);
    }
    return linha;
  };
  for (const r of lote) {
    const dia = inicioDoDiaEDoMes(r.em.getTime(), r.fuso).dia;
    const chaveId = r.chaveId ?? '';
    const conta = r.contaServidaId ?? '';
    const l = linhaDe(dia, chaveId, conta, conta ? (r.modeloServido ?? '') : '', r.endpoint);
    const sucesso = r.status >= 200 && r.status < 300;
    l.pedidos++;
    if (sucesso) l.ok++;
    if (ehBloqueioDaPolitica(r.motivoDoBloqueio)) l.bloqueados++;
    if (sucesso && r.tentativas.some((t) => t.resultado === 'failed')) l.desvios++;
    l.entrada += r.uso?.entrada ?? 0;
    l.saida += r.uso?.saida ?? 0;
    l.cache += r.uso?.cache ?? 0;
    l.escritaDeCache += r.uso?.escritaDeCache ?? 0;
    const poupou = economizado(r);
    l.poupados += poupou?.tokens ?? 0;
    l.poupadosUsd += poupou?.usd ?? 0;
    l.custoUsd += r.custoUsd ?? 0;
    l.equivalenteUsd += r.equivalenteUsd ?? 0;
    l.latenciaSomaMs += r.latenciaMs;
    l.latencia[faixaDe(r.latenciaMs)]!++;
    if (r.primeiroTokenMs !== null) {
      l.primeiroTokenSomaMs += r.primeiroTokenMs;
      l.primeiroTokenN++;
    }
    for (const t of r.tentativas) if (t.resultado === 'failed') linhaDe(dia, chaveId, t.contaId, t.modelo, r.endpoint).falhasDeTentativa++;
  }
  // Sempre na mesma ordem: dois processos gravando o mesmo dia travam as linhas em sequência, sem esperar um pelo outro.
  return [...linhas.values()].sort((a, b) => (JSON.stringify([a.dia, a.chaveId, a.contaId, a.modelo, a.rota]) < JSON.stringify([b.dia, b.chaveId, b.contaId, b.modelo, b.rota]) ? -1 : 1));
}

/** Soma uma linha no `StatsDaily` (upsert com incremento, atômico no Postgres). O provedor vem da conta, na hora de gravar. */
function somarNoResumo(l: LinhaDoResumo) {
  return db().$executeRaw`
    INSERT INTO "StatsDaily" ("day", "keyId", "accountId", "model", "endpoint", "providerId", "exato", "requests", "ok", "blocked", "fallbacks", "attemptFailures",
                              "inputTokens", "outputTokens", "cachedTokens", "cacheWriteTokens", "savedTokens", "costUsd", "equivUsd", "savedEquivUsd",
                              "latencySumMs", "latencyHist", "ttftSumMs", "ttftCount")
    VALUES (${new Date(`${l.dia}T00:00:00Z`)}::date, ${l.chaveId}, ${l.contaId}, ${l.modelo}, ${l.rota},
            coalesce((SELECT "providerId" FROM "Account" WHERE id = ${l.contaId}), ''), true,
            ${l.pedidos}, ${l.ok}, ${l.bloqueados}, ${l.desvios}, ${l.falhasDeTentativa},
            ${BigInt(l.entrada)}, ${BigInt(l.saida)}, ${BigInt(l.cache)}, ${BigInt(l.escritaDeCache)}, ${BigInt(l.poupados)},
            ${l.custoUsd}, ${l.equivalenteUsd}, ${l.poupadosUsd},
            ${BigInt(l.latenciaSomaMs)}, ${l.latencia}::int[], ${BigInt(l.primeiroTokenSomaMs)}, ${l.primeiroTokenN})
    ON CONFLICT ("day", "keyId", "accountId", "model", "endpoint") DO UPDATE SET
      "requests" = "StatsDaily"."requests" + EXCLUDED."requests",
      "ok" = "StatsDaily"."ok" + EXCLUDED."ok",
      "blocked" = "StatsDaily"."blocked" + EXCLUDED."blocked",
      "fallbacks" = "StatsDaily"."fallbacks" + EXCLUDED."fallbacks",
      "attemptFailures" = "StatsDaily"."attemptFailures" + EXCLUDED."attemptFailures",
      "inputTokens" = "StatsDaily"."inputTokens" + EXCLUDED."inputTokens",
      "outputTokens" = "StatsDaily"."outputTokens" + EXCLUDED."outputTokens",
      "cachedTokens" = "StatsDaily"."cachedTokens" + EXCLUDED."cachedTokens",
      "cacheWriteTokens" = "StatsDaily"."cacheWriteTokens" + EXCLUDED."cacheWriteTokens",
      "savedTokens" = "StatsDaily"."savedTokens" + EXCLUDED."savedTokens",
      "costUsd" = "StatsDaily"."costUsd" + EXCLUDED."costUsd",
      "equivUsd" = "StatsDaily"."equivUsd" + EXCLUDED."equivUsd",
      "savedEquivUsd" = "StatsDaily"."savedEquivUsd" + EXCLUDED."savedEquivUsd",
      "latencySumMs" = "StatsDaily"."latencySumMs" + EXCLUDED."latencySumMs",
      "latencyHist" = ARRAY(SELECT coalesce(a, 0) + coalesce(b, 0) FROM unnest("StatsDaily"."latencyHist", EXCLUDED."latencyHist") WITH ORDINALITY AS t(a, b, i) ORDER BY i),
      "ttftSumMs" = "StatsDaily"."ttftSumMs" + EXCLUDED."ttftSumMs",
      "ttftCount" = "StatsDaily"."ttftCount" + EXCLUDED."ttftCount"`;
}

/** RequestLog + RequestAttempt + a soma no UsageDaily e no StatsDaily dos registros dados, para UMA transação. */
function operacoes(lote: Registro[]) {
  return [
    db().requestLog.createMany({
      data: lote.map((r) => ({
        id: r.id,
        at: r.em,
        keyId: r.chaveId,
        clientName: r.cliente,
        userAgent: r.userAgent?.slice(0, 300) ?? null,
        endpoint: r.endpoint,
        requestedModel: r.modeloPedido.slice(0, 300),
        comboId: r.comboId,
        ruleId: r.regraId,
        selector: r.seletor,
        status: r.status,
        servedAccountId: r.contaServidaId,
        servedModel: r.modeloServido,
        stream: r.stream,
        latencyMs: r.latenciaMs,
        ttftMs: r.primeiroTokenMs,
        inputTokens: r.uso?.entrada ?? null,
        outputTokens: r.uso?.saida ?? null,
        cachedTokens: r.uso?.cache ?? null,
        cacheWriteTokens: r.uso?.escritaDeCache ?? null,
        usageEstimated: r.uso?.estimado ?? false,
        costUsd: r.custoUsd,
        equivUsd: r.equivalenteUsd,
        blockReason: r.motivoDoBloqueio,
        savedTokens: economizado(r)?.tokens ?? null,
        savedEquivUsd: economizado(r)?.usd ?? null,
        compression: r.compressao ? (r.compressao as unknown as Prisma.InputJsonValue) : undefined,
        trace: r.rastro as unknown as Prisma.InputJsonValue,
      })),
    }),
    db().requestAttempt.createMany({
      data: lote.flatMap((r) =>
        r.tentativas.map((t, i) => ({
          requestId: r.id,
          position: i,
          stageIndex: t.estagio,
          accountId: t.contaId,
          model: t.modelo,
          outcome: t.resultado,
          status: t.status,
          error: t.erro?.slice(0, 500) ?? null,
          latencyMs: t.latenciaMs,
        })),
      ),
    }),
    ...lote
      .filter((r) => r.contaServidaId && r.modeloServido)
      .map((r) => {
        const dia = inicioDoDiaEDoMes(r.em.getTime(), r.fuso).dia;
        return db().$executeRaw`
          INSERT INTO "UsageDaily" ("day", "keyId", "accountId", "model", "requests", "inputTokens", "outputTokens", "cachedTokens", "cacheWriteTokens", "costUsd", "equivUsd", "savedTokens", "savedEquivUsd")
          VALUES (${new Date(`${dia}T00:00:00Z`)}::date, ${r.chaveId ?? ''}, ${r.contaServidaId}, ${r.modeloServido}, 1,
                  ${BigInt(r.uso?.entrada ?? 0)}, ${BigInt(r.uso?.saida ?? 0)}, ${BigInt(r.uso?.cache ?? 0)}, ${BigInt(r.uso?.escritaDeCache ?? 0)}, ${r.custoUsd ?? 0}, ${r.equivalenteUsd ?? 0},
                  ${BigInt(economizado(r)?.tokens ?? 0)}, ${economizado(r)?.usd ?? 0})
          ON CONFLICT ("day", "keyId", "accountId", "model") DO UPDATE SET
            "requests" = "UsageDaily"."requests" + 1,
            "inputTokens" = "UsageDaily"."inputTokens" + EXCLUDED."inputTokens",
            "outputTokens" = "UsageDaily"."outputTokens" + EXCLUDED."outputTokens",
            "cachedTokens" = "UsageDaily"."cachedTokens" + EXCLUDED."cachedTokens",
            "cacheWriteTokens" = "UsageDaily"."cacheWriteTokens" + EXCLUDED."cacheWriteTokens",
            "costUsd" = "UsageDaily"."costUsd" + EXCLUDED."costUsd",
            "equivUsd" = "UsageDaily"."equivUsd" + EXCLUDED."equivUsd",
            "savedTokens" = "UsageDaily"."savedTokens" + EXCLUDED."savedTokens",
            "savedEquivUsd" = "UsageDaily"."savedEquivUsd" + EXCLUDED."savedEquivUsd"`;
      }),
    ...resumoDoLote(lote).map(somarNoResumo),
  ];
}

/** Último uso e último IP de cada chave do lote (a tela de chaves mostra; ajuda a achar chave esquecida ou vazada). */
async function anotarUltimoUso(lote: Registro[]): Promise<void> {
  const ultimoDaChave = new Map<string, Registro>();
  for (const r of lote) if (r.chaveId && (ultimoDaChave.get(r.chaveId)?.em ?? 0) < r.em) ultimoDaChave.set(r.chaveId, r);
  try {
    await Promise.all([...ultimoDaChave].map(([id, r]) => db().apiKey.updateMany({ where: { id, OR: [{ lastUsedAt: null }, { lastUsedAt: { lt: r.em } }] }, data: { lastUsedAt: r.em, lastIp: r.ip } })));
  } catch (erro) {
    log.warn({ erro: (erro as Error).message }, 'não foi possível atualizar o último uso das chaves');
  }
}
