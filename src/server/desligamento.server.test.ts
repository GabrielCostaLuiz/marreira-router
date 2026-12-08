// Desligamento no deploy: o último registro e o estado das contas vão ao banco antes de o processo sair.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { aoDesligar } from './desligamento';
import { descarregarRegistros, gravarRegistroNaHora, novoIdDeRequisicao, registrar } from './proxy/registro';

const ate = async (condicao: () => boolean, ms = 3_000) => {
  for (const fim = Date.now() + ms; !condicao() && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 20));
};

beforeEach(async () => {
  await descarregarRegistros();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily" RESTART IDENTITY CASCADE');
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
        custoUsd: null, equivalenteUsd: null, motivoDoBloqueio: null, compressao: null, rastro: [], tentativas: [], fuso: 'UTC', ip: null,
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

// O build do Next dá a cada camada (páginas e rotas, ações, instrumentação) a própria cópia de todo módulo. Em teste há
// uma só, e era por isso que o caso de cima passava enquanto, em produção, o desligamento esvaziava uma fila vazia.
// `vi.resetModules()` + `import()` cria a segunda cópia, como o build cria.
describe('desligamento com uma cópia do módulo por camada, como no build', () => {
  const registro = (modelo: string) => ({
    id: novoIdDeRequisicao(), em: new Date(), chaveId: null, cliente: null, userAgent: null, endpoint: '/v1/chat/completions', modeloPedido: modelo, comboId: null,
    regraId: null, seletor: null, status: 200, contaServidaId: null, modeloServido: null, stream: false, latenciaMs: 1, primeiroTokenMs: null, uso: null,
    custoUsd: null, equivalenteUsd: null, motivoDoBloqueio: null, compressao: null, rastro: [], tentativas: [], fuso: 'UTC', ip: null,
  });

  it('o que o proxy enfileira numa cópia, a instrumentação grava pela outra', async () => {
    vi.resetModules();
    const doProxy = await import('./proxy/registro');
    vi.resetModules();
    const daInstrumentacao = await import('./proxy/registro');
    expect(daInstrumentacao.registrar).not.toBe(doProxy.registrar);

    doProxy.registrar(registro('pela-copia-do-proxy'));
    await daInstrumentacao.descarregarRegistros();
    expect(await db().requestLog.count({ where: { requestedModel: 'pela-copia-do-proxy' } })).toBe(1);
  });

  it('"gravar na hora", ligado pela instrumentação, vale para o registro seguinte do proxy', async () => {
    vi.resetModules();
    const doProxy = await import('./proxy/registro');
    vi.resetModules();
    const daInstrumentacao = await import('./proxy/registro');
    try {
      daInstrumentacao.gravarRegistroNaHora();
      doProxy.registrar(registro('na-hora'));
      // Sem esperar o lote de 1 s e sem ninguém mandar descarregar.
      let gravados = 0;
      for (const fim = Date.now() + 700; gravados === 0 && Date.now() < fim; ) {
        await new Promise((r) => setTimeout(r, 20));
        gravados = await db().requestLog.count({ where: { requestedModel: 'na-hora' } });
      }
      expect(gravados).toBe(1);
    } finally {
      daInstrumentacao.gravarRegistroNaHora(false);
    }
  });
});
