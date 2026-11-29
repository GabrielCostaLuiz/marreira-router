// Registro das requisições em LOTE: a resposta ao cliente nunca espera o banco. A cada 1 s (ou 100 itens) grava
// RequestLog + RequestAttempt e soma o UsageDaily (upsert com incremento, atômico no Postgres).
import { randomUUID } from 'node:crypto';
import type { CompressaoDoPedido } from '@/engine/esquemas';
import type { PassoDoRastro } from '@/engine/tipos';
import { Prisma } from '@/generated/prisma/client';
import { logDaArea } from '@/lib/log';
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

/** RequestLog + RequestAttempt + a soma no UsageDaily dos registros dados, para UMA transação. */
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
