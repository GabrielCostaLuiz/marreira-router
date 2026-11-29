// Registro em lote contra o Postgres de teste: um registro com texto que o Postgres recusa não pode levar o lote junto.
// O lote é UMA transação de até 100 requisições (RequestLog + RequestAttempt + UsageDaily): antes, um `\u0000` no nome
// do modelo (basta o cliente mandar) ou meio emoji no rastro (mensagem do provedor cortada no meio do par) fazia a
// transação inteira falhar, e sumiam o registro e o CONSUMO de todas as outras requisições daquele segundo.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { aceitoPeloBanco, db, textoQueOBancoAceita } from '@/server/db';
import { descarregarRegistros, novoIdDeRequisicao, registrar, type Registro } from './registro';

const registro = (mudanca: Partial<Registro> = {}): Registro => ({
  id: novoIdDeRequisicao(), em: new Date(), chaveId: 'k1', cliente: null, userAgent: null, endpoint: '/v1/chat/completions', modeloPedido: 'claude-sonnet-5-5', comboId: null,
  regraId: null, seletor: null, status: 200, contaServidaId: 'a1', modeloServido: 'claude-sonnet-5-5', stream: false, latenciaMs: 10, primeiroTokenMs: null,
  uso: { entrada: 100, saida: 20, cache: 0, escritaDeCache: 0, estimado: false }, custoUsd: 0.01, equivalenteUsd: 0.01, motivoDoBloqueio: null, compressao: null,
  rastro: [{ tipo: 'fim', estado: 'ok', titulo: 'Respondido', detalhe: 'ok' }],
  tentativas: [{ estagio: 0, contaId: 'a1', modelo: 'claude-sonnet-5-5', resultado: 'ok', status: 200, erro: null, latenciaMs: 10 }],
  fuso: 'UTC', ip: null,
  ...mudanca,
});

beforeEach(async () => {
  await descarregarRegistros();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await db().$disconnect();
});

describe('textoQueOBancoAceita', () => {
  it('tira o NUL e conserta o meio par de emoji; o resto fica como veio', () => {
    expect(textoQueOBancoAceita('gpt\u0000-5')).toBe('gpt-5');
    expect(textoQueOBancoAceita('falhou \ud83d')).toBe('falhou �');
    expect(textoQueOBancoAceita('ação “ok” 😀\n\ttab')).toBe('ação “ok” 😀\n\ttab');
  });

  it('vale para o valor inteiro (chaves inclusive), sem mexer no original, em data e em número', () => {
    const quando = new Date(0);
    const original = { 'gpt\u0000': { ate: 5, erro: 'x\ud83d' }, lista: ['a\u0000'], quando, nada: null };
    expect(aceitoPeloBanco(original)).toEqual({ gpt: { ate: 5, erro: 'x�' }, lista: ['a'], quando, nada: null });
    expect(Object.keys(original)[0]).toBe('gpt\u0000');
  });
});

describe('registro em lote', () => {
  it('um registro com NUL ou meio emoji não derruba os outros do lote', async () => {
    registrar(registro());
    registrar(
      registro({
        modeloPedido: 'gpt\u0000-5',
        userAgent: 'cliente\u0000/1.0',
        // A mensagem do provedor cortada no meio de um emoji: o `slice` deixa só a primeira metade do par.
        rastro: [{ tipo: 'tentativa', estado: 'fail', titulo: 'cc@a', detalhe: 'erro do provedor 😀'.slice(0, -1) }],
        tentativas: [{ estagio: 0, contaId: 'a1', modelo: 'claude\u0000', resultado: 'failed', status: 500, erro: 'x\u0000y', latenciaMs: 10 }],
      }),
    );
    registrar(registro());
    await descarregarRegistros();

    const gravados = await db().requestLog.findMany({ orderBy: { at: 'asc' }, select: { requestedModel: true, userAgent: true, trace: true } });
    expect(gravados).toHaveLength(3);
    const estranho = gravados.find((g) => g.requestedModel !== 'claude-sonnet-5-5');
    expect(estranho).toMatchObject({ requestedModel: 'gpt-5', userAgent: 'cliente/1.0', trace: [{ detalhe: 'erro do provedor �' }] });
    expect(await db().requestAttempt.count()).toBe(3);
    // O consumo das três entra no agregado que alimenta o orçamento da chave.
    expect((await db().usageDaily.findMany({ select: { requests: true, inputTokens: true } })).map((u) => ({ ...u, inputTokens: Number(u.inputTokens) }))).toEqual([{ requests: 3, inputTokens: 300 }]);
  });

  it('se ainda assim um registro for recusado, só ele se perde', async () => {
    const repetido = registro();
    registrar(registro());
    registrar(repetido);
    // Mesmo id duas vezes: a chave primária recusa, e isso não se conserta limpando texto.
    registrar({ ...repetido });
    registrar(registro());
    await descarregarRegistros();

    expect(await db().requestLog.count()).toBe(3);
    expect((await db().usageDaily.findMany({ select: { requests: true } })).map((u) => u.requests)).toEqual([3]);
  });

  it('a escrita de cache fica na requisição e soma no dia; sem uso relatado fica nula', async () => {
    registrar(registro({ uso: { entrada: 100, saida: 20, cache: 30, escritaDeCache: 40, estimado: false } }));
    registrar(registro({ uso: { entrada: 100, saida: 20, cache: 0, escritaDeCache: 5, estimado: false } }));
    registrar(registro({ uso: null }));
    await descarregarRegistros();
    expect((await db().requestLog.findMany({ select: { cacheWriteTokens: true } })).map((r) => r.cacheWriteTokens).sort()).toEqual([40, 5, null]);
    expect((await db().usageDaily.findMany({ select: { cacheWriteTokens: true } })).map((u) => Number(u.cacheWriteTokens))).toEqual([45]);
  });
});
