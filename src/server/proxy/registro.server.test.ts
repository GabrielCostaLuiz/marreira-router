// Registro em lote contra o Postgres de teste: um registro com texto que o Postgres recusa não pode levar o lote junto.
// O lote é UMA transação de até 100 requisições (RequestLog + RequestAttempt + UsageDaily + StatsDaily): antes, um `\u0000` no nome
// do modelo (basta o cliente mandar) ou meio emoji no rastro (mensagem do provedor cortada no meio do par) fazia a
// transação inteira falhar, e sumiam o registro e o CONSUMO de todas as outras requisições daquele segundo.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { aceitoPeloBanco, db, textoQueOBancoAceita } from '@/server/db';
import { descarregarRegistros, novoIdDeRequisicao, registrar, resumoDoLote, type Registro } from './registro';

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
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily" RESTART IDENTITY CASCADE');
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

const falhaNa = (contaId: string, modelo = 'claude-sonnet-5-5') => ({ estagio: 0, contaId, modelo, resultado: 'failed' as const, status: 500, erro: 'fora do ar', latenciaMs: 5 });
const semConta = { contaServidaId: null, modeloServido: null, uso: null, custoUsd: null, equivalenteUsd: null } as const;

describe('resumo diário (StatsDaily)', () => {
  it('classifica como a Visão geral: 2xx é sucesso, bloqueio da política sai da taxa, falha de entrega conta contra', () => {
    const linhas = resumoDoLote([
      registro(),
      registro({ ...semConta, status: 429, motivoDoBloqueio: 'limite_da_chave', tentativas: [] }),
      registro({ ...semConta, status: 502, motivoDoBloqueio: 'falha_upstream', tentativas: [falhaNa('a1'), falhaNa('a2')] }),
      registro({ ...semConta, status: 429, motivoDoBloqueio: 'sem_rota', tentativas: [] }),
    ]);
    const semServir = linhas.find((l) => l.contaId === '')!;
    expect(semServir).toMatchObject({ modelo: '', pedidos: 3, ok: 0, bloqueados: 1 });
    // `pedidos - ok - bloqueados` = as duas falhas (a de entrega e a do provedor): é o que entra contra o sucesso.
    expect(semServir.pedidos - semServir.ok - semServir.bloqueados).toBe(2);
    expect(semServir.custoUsd).toBe(0);
    expect(linhas.find((l) => l.contaId === 'a1')).toMatchObject({ pedidos: 1, ok: 1, falhasDeTentativa: 1 });
    // A falha de tentativa da conta que NÃO serviu vira linha própria, sem pedido.
    expect(linhas.find((l) => l.contaId === 'a2')).toMatchObject({ pedidos: 0, ok: 0, falhasDeTentativa: 1, latenciaSomaMs: 0 });
  });

  it('pedido servido que passou por uma tentativa com falha conta como desvio; o que falhou de ponta a ponta, não', () => {
    const [servido, naoServido] = [
      resumoDoLote([registro({ tentativas: [falhaNa('a2'), { ...registro().tentativas[0]! }] })]).find((l) => l.contaId === 'a1')!,
      resumoDoLote([registro({ ...semConta, status: 502, motivoDoBloqueio: 'falha_upstream', tentativas: [falhaNa('a2')] })]).find((l) => l.contaId === '')!,
    ];
    expect(servido.desvios).toBe(1);
    expect(naoServido.desvios).toBe(0);
  });

  it('o dia é o da instância: três da manhã em UTC ainda é o dia anterior em Manaus', () => {
    const em = new Date('2026-12-02T03:00:00Z');
    expect(resumoDoLote([registro({ em, fuso: 'UTC' })])[0]!.dia).toBe('2026-12-02');
    expect(resumoDoLote([registro({ em, fuso: 'America/Manaus' })])[0]!.dia).toBe('2026-12-01');
  });

  it('grava uma linha por dia, chave, conta, modelo e rota, e dois lotes somam (inclusive o histograma de latência)', async () => {
    registrar(registro({ latenciaMs: 30, primeiroTokenMs: 10 }));
    registrar(registro({ latenciaMs: 3000, primeiroTokenMs: 20 }));
    registrar(registro({ endpoint: '/v1/messages', latenciaMs: 100 }));
    await descarregarRegistros();
    registrar(registro({ latenciaMs: 49 }));
    await descarregarRegistros();

    const linhas = await db().statsDaily.findMany({ orderBy: { endpoint: 'asc' } });
    expect(linhas.map((l) => l.endpoint)).toEqual(['/v1/chat/completions', '/v1/messages']);
    const [chat, mensagens] = linhas;
    expect(chat).toMatchObject({ keyId: 'k1', accountId: 'a1', model: 'claude-sonnet-5-5', exato: true, requests: 3, ok: 3, blocked: 0, fallbacks: 0, attemptFailures: 0, inputTokens: 300n, outputTokens: 60n, latencySumMs: 3079n, ttftSumMs: 30n, ttftCount: 2 });
    expect(Number(chat!.costUsd)).toBeCloseTo(0.03, 6);
    // 30 e 49 ms na faixa 0; 3000 ms na faixa 7 (o limite pertence à faixa de cima).
    expect(chat!.latencyHist).toEqual([2, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
    expect(mensagens).toMatchObject({ requests: 1 });
    expect(mensagens!.latencyHist[2]).toBe(1);
  });

  it('o resumo cobre o que o UsageDaily não cobre: bloqueado, falha de entrega e tentativa falha de outra conta', async () => {
    registrar(registro({ ...semConta, status: 429, motivoDoBloqueio: 'limite_da_chave', tentativas: [] }));
    registrar(registro({ tentativas: [falhaNa('a2'), { ...registro().tentativas[0]! }] }));
    await descarregarRegistros();

    const linhas = await db().statsDaily.findMany({ orderBy: { accountId: 'asc' } });
    expect(linhas.map((l) => [l.accountId, l.requests, l.ok, l.blocked, l.fallbacks, l.attemptFailures])).toEqual([
      ['', 1, 0, 1, 0, 0],
      ['a1', 1, 1, 0, 1, 0],
      ['a2', 0, 0, 0, 0, 1],
    ]);
    // O UsageDaily segue só com o servido (é ele que alimenta o orçamento da chave).
    expect((await db().usageDaily.findMany()).map((u) => u.requests)).toEqual([1]);
  });

  it('o provedor vem da conta, na hora de gravar; conta que não existe fica com provedor vazio', async () => {
    // A base de teste é compartilhada: outro arquivo pode ter deixado a conta `a1` (foi o que reprovou na suíte inteira).
    await db().$executeRawUnsafe('TRUNCATE "Account", "Provider", "DataKey" RESTART IDENTITY CASCADE');
    const chave = await db().dataKey.create({ data: { wrapped: Buffer.from([0]) } });
    await db().provider.create({ data: { id: 'pr1', upstreamId: 'x', name: 'Provedor 1', kind: 'apikey', models: [] } });
    await db().account.create({ data: { id: 'a1', providerId: 'pr1', alias: 'principal', label: 'A1', tags: [], credentials: Buffer.from([0]), dataKeyId: chave.id } });
    try {
      registrar(registro({ contaServidaId: 'a1' }));
      registrar(registro({ contaServidaId: 'sumiu', tentativas: [] }));
      await descarregarRegistros();
      const linhas = await db().statsDaily.findMany({ orderBy: { accountId: 'asc' } });
      expect(linhas.map((l) => [l.accountId, l.providerId])).toEqual([['a1', 'pr1'], ['sumiu', '']]);
    } finally {
      await db().$executeRawUnsafe('TRUNCATE "Account", "Provider", "DataKey" RESTART IDENTITY CASCADE');
    }
  });

  it('um registro recusado não deixa meio resumo: o lote é uma transação só', async () => {
    const repetido = registro();
    registrar(registro());
    registrar(repetido);
    registrar({ ...repetido });
    await descarregarRegistros();
    // Os dois bons entram (um a um, depois que o lote falhou); o duplicado se perde INTEIRO, resumo incluído.
    expect(await db().requestLog.count()).toBe(2);
    expect((await db().statsDaily.findMany()).map((l) => l.requests)).toEqual([2]);
  });
});
