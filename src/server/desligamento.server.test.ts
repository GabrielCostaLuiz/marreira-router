// Desligamento no deploy: o último registro e o estado das contas vão ao banco antes de o processo sair.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { aoDesligar } from './desligamento';
import { descarregarRegistros, gravarRegistroNaHora, novoIdDeRequisicao, registrar } from './proxy/registro';

const ate = async (condicao: () => boolean, ms = 3_000) => {
  for (const fim = Date.now() + ms; !condicao() && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 20));
};

beforeEach(async () => {
  await descarregarRegistros();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await db().$disconnect();
});

describe('desligamento', () => {
  it('no SIGTERM, o registro grava na hora e a saída do processo espera a gravação', async () => {
    const saidas: unknown[] = [];
    const original = process.exit;
    process.exit = ((codigo?: number) => void saidas.push(codigo)) as typeof process.exit;
    try {
      aoDesligar('SIGTERM');
      registrar({
        id: novoIdDeRequisicao(), em: new Date(), chaveId: null, cliente: null, userAgent: null, endpoint: '/v1/chat/completions', modeloPedido: 'm', comboId: null,
        regraId: null, seletor: null, status: 200, contaServidaId: null, modeloServido: null, stream: false, latenciaMs: 1, primeiroTokenMs: null, uso: null,
        custoUsd: null, equivalenteUsd: null, motivoDoBloqueio: null, rastro: [], tentativas: [], fuso: 'UTC', ip: null,
      });
      // O Next chama `process.exit` quando a última resposta termina: a saída só acontece depois da gravação.
      process.exit(143);
      await ate(() => saidas.length > 0);
      expect(saidas).toEqual([143]);
      expect(await db().requestLog.count()).toBe(1);
      expect(estadoVivo().gravarNaHora).toBe(true);
    } finally {
      process.exit = original;
      gravarRegistroNaHora(false);
      estadoVivo().gravarNaHora = false;
    }
  });
});
