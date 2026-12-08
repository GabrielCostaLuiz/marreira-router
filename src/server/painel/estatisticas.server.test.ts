// Estatísticas por período contra o Postgres de teste. O que sustenta o desenho: as DUAS fontes (o registro detalhado e o
// resumo diário) lidas sobre os MESMOS pedidos, escritos pelo caminho real (`registrar`), dão os mesmos números, para a
// instância toda e para cada alvo (provedor, chave, rota). Sem isso, trocar de 7 para 30 dias mudaria o total de lugar.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { faixaDe } from '@/lib/histograma';
import { somarDias } from '@/lib/periodos';
import { db } from '@/server/db';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { inicioDoDiaEDoMes } from '@/server/proxy/chave';
import { descarregarRegistros, novoIdDeRequisicao, registrar, type Registro, type Tentativa } from '@/server/proxy/registro';
import { estatisticas, type Alvo } from './estatisticas';

const AGORA = Date.now();
const HORA = 3_600_000;
let fuso = 'UTC';

const falha = (contaId: string, modelo = 'opus'): Tentativa => ({ estagio: 0, contaId, modelo, resultado: 'failed', status: 500, erro: 'fora do ar', latenciaMs: 5 });
const certa = (contaId: string, modelo = 'opus'): Tentativa => ({ estagio: 0, contaId, modelo, resultado: 'ok', status: 200, erro: null, latenciaMs: 10 });

/** Um pedido servido por `conta` há `horas` horas; `mudanca` vira outro caso. */
const pedido = (horas: number, conta: string | null, mudanca: Partial<Registro> = {}): Registro => ({
  id: novoIdDeRequisicao(),
  em: new Date(AGORA - horas * HORA),
  chaveId: 'k1',
  cliente: null,
  userAgent: null,
  endpoint: '/v1/chat/completions',
  modeloPedido: 'opus',
  comboId: null,
  regraId: null,
  seletor: null,
  status: 200,
  contaServidaId: conta,
  modeloServido: conta ? 'opus' : null,
  stream: false,
  latenciaMs: 100,
  primeiroTokenMs: 40,
  uso: conta ? { entrada: 100, saida: 50, cache: 20, escritaDeCache: 0, estimado: false } : null,
  custoUsd: conta ? 0.1 : null,
  equivalenteUsd: conta ? 0.1 : null,
  motivoDoBloqueio: null,
  compressao: null,
  rastro: [{ tipo: 'fim', estado: 'ok', titulo: 'Respondido', detalhe: 'ok' }],
  tentativas: conta ? [certa(conta)] : [],
  fuso,
  ip: null,
  ...mudanca,
});

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "Account", "Provider", "DataKey", "Settings" RESTART IDENTITY CASCADE');
  invalidarFoto();
  fuso = (await obterFoto()).configuracao.prefs.tz;
  const chave = await db().dataKey.create({ data: { wrapped: Buffer.from([0]) } });
  await db().provider.create({ data: { id: 'pa', upstreamId: 'x', name: 'Provedor A', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'pb', upstreamId: 'y', name: 'Provedor B', kind: 'apikey', models: ['opus'] } });
  for (const [id, provedor] of [['a1', 'pa'], ['a2', 'pa'], ['b1', 'pb']] as const) {
    await db().account.create({ data: { id, providerId: provedor, alias: id, label: id, tags: [], credentials: Buffer.from([0]), dataKeyId: chave.id } });
  }
  // Seis pedidos, de 12 h a 84 h atrás (dentro dos 7 dias nas duas fontes, longe da virada do dia).
  registrar(pedido(12, 'a1', { latenciaMs: 100 }));
  // Servido por a2 depois de a1 falhar: um DESVIO (falha absorvida).
  registrar(pedido(12, 'a2', { endpoint: '/v1/messages', latenciaMs: 3000, tentativas: [falha('a1'), certa('a2')] }));
  registrar(pedido(36, 'b1', { chaveId: 'k2', latenciaMs: 800, custoUsd: 0.4, equivalenteUsd: 0.4 }));
  // Bloqueio da política: sai da taxa de sucesso.
  registrar(pedido(36, null, { chaveId: 'k2', status: 429, motivoDoBloqueio: 'limite_da_chave', latenciaMs: 5 }));
  // Falha de ponta a ponta (as duas contas do provedor A falharam): conta CONTRA o sucesso.
  registrar(pedido(60, null, { status: 502, motivoDoBloqueio: 'falha_upstream', latenciaMs: 900, tentativas: [falha('a1'), falha('a2')] }));
  registrar(pedido(84, 'a1', { latenciaMs: 50 }));
  await descarregarRegistros();
});

afterAll(async () => {
  await db().$disconnect();
});

const lerAsDuas = async (alvo: Alvo, detalhes: Array<'conta' | 'modelo' | 'rota'> = []) => ({
  registro: await estatisticas('7d', alvo, { agora: AGORA, fonte: 'registro', detalhes }),
  resumo: await estatisticas('7d', alvo, { agora: AGORA, fonte: 'resumo', detalhes }),
});

/** O que as duas fontes têm de dizer igual. O p95 e a mediana do primeiro token só se aproximam (faixa x exato). */
const iguais = (a: Awaited<ReturnType<typeof estatisticas>>, b: Awaited<ReturnType<typeof estatisticas>>) => {
  const essencial = (e: typeof a) => ({ total: e.total, ok: e.ok, bloqueadas: e.bloqueadas, desvios: e.desvios, falhasDeTentativa: e.falhasDeTentativa, sucesso: e.sucesso, tokens: e.tokens, entrada: e.entrada, cache: e.cache, totalAnterior: e.totalAnterior });
  expect(essencial(b)).toEqual(essencial(a));
  expect(b.custo).toBeCloseTo(a.custo, 6);
  expect(b.equivalente).toBeCloseTo(a.equivalente, 6);
  expect(b.series.requisicoes.reduce((s, x) => s + x, 0)).toBe(a.series.requisicoes.reduce((s, x) => s + x, 0));
  expect(b.porTipo.map((t) => t.tipo).sort()).toEqual(a.porTipo.map((t) => t.tipo).sort());
  // O p95 do resumo é uma aproximação: o exato interpola ENTRE dois pedidos, e o histograma, DENTRO da faixa onde o percentil
  // cai. Com pouca amostra elas caem em faixas vizinhas (aqui, 2475 ms contra ~5100 ms); com muita, na mesma. Nunca mais longe.
  expect(b.p95 === null).toBe(a.p95 === null);
  if (a.p95 !== null && b.p95 !== null) expect(Math.abs(faixaDe(b.p95) - faixaDe(a.p95))).toBeLessThanOrEqual(1);
  for (const d of Object.keys(a.detalhes) as Array<'conta' | 'modelo' | 'rota'>) {
    const linhas = (e: typeof a) => (e.detalhes[d] ?? []).map((l) => ({ id: l.id, pedidos: l.pedidos, ok: l.ok, bloqueados: l.bloqueados, falhasDeTentativa: l.falhasDeTentativa, tokens: l.tokens, sucesso: l.sucesso }));
    expect(linhas(b)).toEqual(linhas(a));
  }
};

describe('a instância toda', () => {
  it('7 dias: os números certos, e as duas fontes concordam', async () => {
    const { registro, resumo } = await lerAsDuas({ tipo: 'tudo' }, ['conta', 'modelo', 'rota']);
    expect(registro).toMatchObject({ fonte: 'registro', total: 6, ok: 4, bloqueadas: 1, desvios: 1, falhasDeTentativa: 3, tokens: 600, entrada: 400, cache: 80, totalAnterior: 0, p95Aproximado: false, primeiroTokenTipo: 'mediana' });
    // 4 de 5 pedidos que contam (o bloqueio da política sai da conta): a falha de ponta a ponta fica contra.
    expect(registro.sucesso).toBeCloseTo(80);
    expect(registro.custo).toBeCloseTo(0.7);
    expect(resumo).toMatchObject({ fonte: 'resumo', granularidade: 'dia', p95Aproximado: true, primeiroTokenTipo: 'media', exatoDesde: null, semDetalhe: false });
    iguais(registro, resumo);
    expect(registro.porTipo.find((t) => t.tipo === 'oauth')).toMatchObject({ custo: 0.3 });
  });

  it('24 h só vê o que é de 24 h, e compara com as 24 h antes', async () => {
    const e = await estatisticas('24h', { tipo: 'tudo' }, { agora: AGORA });
    expect(e).toMatchObject({ total: 2, totalAnterior: 2, desvios: 1 });
    expect(e.series.requisicoes).toHaveLength(24);
  });

  it('"tudo" começa no primeiro dia com pedido, soma tudo e não tem período anterior', async () => {
    const e = await estatisticas('tudo', { tipo: 'tudo' }, { agora: AGORA });
    expect(e).toMatchObject({ total: 6, totalAnterior: null, granularidade: 'dia' });
    expect(e.series.requisicoes.reduce((s, x) => s + x, 0)).toBe(6);
    const hoje = inicioDoDiaEDoMes(AGORA, fuso).dia;
    const primeiro = inicioDoDiaEDoMes(AGORA - 84 * HORA, fuso).dia;
    expect(e.series.requisicoes).toHaveLength(Math.round((Date.parse(hoje) - Date.parse(primeiro)) / 86_400_000) + 1);
    expect(e.inicioMs).toBe(Date.parse(`${primeiro}T00:00:00Z`));
  });
});

describe('por alvo', () => {
  it('provedor: vale pelas contas dele; a falha de tentativa é da conta tentada, não da que serviu', async () => {
    const { registro, resumo } = await lerAsDuas({ tipo: 'provedor', id: 'pa' }, ['conta', 'modelo']);
    // a1 serviu 2, a2 serviu 1; a1 falhou 2 vezes (no desvio e na falha de ponta a ponta) e a2 uma.
    expect(registro).toMatchObject({ total: 3, ok: 3, bloqueadas: 0, desvios: 1, falhasDeTentativa: 3 });
    expect(registro.detalhes.conta!.map((l) => [l.id, l.pedidos, l.falhasDeTentativa])).toEqual([
      ['a1', 2, 2],
      ['a2', 1, 1],
    ]);
    expect(registro.detalhes.modelo!.map((l) => [l.id, l.pedidos])).toEqual([['opus', 3]]);
    iguais(registro, resumo);
    // O outro provedor não herda nada disso.
    const b = await lerAsDuas({ tipo: 'provedor', id: 'pb' }, ['conta']);
    expect(b.registro).toMatchObject({ total: 1, falhasDeTentativa: 0, desvios: 0 });
    iguais(b.registro, b.resumo);
  });

  it('chave: só o que ela mandou, com o bloqueio dela', async () => {
    const { registro, resumo } = await lerAsDuas({ tipo: 'chave', id: 'k2' }, ['conta', 'rota']);
    expect(registro).toMatchObject({ total: 2, ok: 1, bloqueadas: 1, falhasDeTentativa: 0 });
    expect(registro.sucesso).toBeCloseTo(100);
    iguais(registro, resumo);
  });

  it('rota: pedidos, desvio e falha de tentativa da rota', async () => {
    const { registro, resumo } = await lerAsDuas({ tipo: 'rota', id: '/v1/messages' }, ['conta']);
    expect(registro).toMatchObject({ total: 1, ok: 1, desvios: 1, falhasDeTentativa: 1 });
    iguais(registro, resumo);
    const porRota = await lerAsDuas({ tipo: 'tudo' }, ['rota']);
    expect(porRota.registro.detalhes.rota!.map((l) => [l.id, l.pedidos])).toEqual([
      ['/v1/chat/completions', 5],
      ['/v1/messages', 1],
    ]);
  });

  it('alvo sem pedido nenhum devolve zeros e sucesso nulo, não 100 nem erro', async () => {
    const e = await estatisticas('30d', { tipo: 'rota', id: '/v1/embeddings' }, { agora: AGORA, detalhes: ['conta', 'rota'] });
    expect(e).toMatchObject({ total: 0, sucesso: null, p95: null, primeiroToken: null, tokens: 0, detalhes: { conta: [], rota: [] } });
    expect(e.series.requisicoes).toEqual(new Array(30).fill(0));
  });
});

describe('dias sem registro detalhado', () => {
  it('o resumo diz desde quando sucesso e latência existem; pedidos, tokens e custo valem o período todo', async () => {
    const hoje = inicioDoDiaEDoMes(AGORA, fuso).dia;
    await db().statsDaily.create({ data: { day: new Date(`${somarDias(hoje, -40)}T00:00:00Z`), keyId: 'k1', accountId: 'a1', model: 'opus', endpoint: '', providerId: 'pa', exato: false, requests: 10, inputTokens: 1000n, outputTokens: 500n, costUsd: 2 } });
    try {
      const noventa = await estatisticas('90d', { tipo: 'tudo' }, { agora: AGORA });
      expect(noventa).toMatchObject({ total: 16, tokens: 2100, semDetalhe: false });
      expect(noventa.custo).toBeCloseTo(2.7);
      // O sucesso conta só os dias medidos: 4 de 5, como antes. Os 10 pedidos do dia sem detalhe não viram "10 falhas".
      expect(noventa.sucesso).toBeCloseTo(80);
      expect(noventa.exatoDesde).toBe(inicioDoDiaEDoMes(AGORA - 84 * HORA, fuso).dia);

      // 30 dias não chega ao dia sem detalhe: nada a avisar.
      expect(await estatisticas('30d', { tipo: 'tudo' }, { agora: AGORA })).toMatchObject({ total: 6, exatoDesde: null });

      // O provedor também enxerga os dias sem detalhe (têm conta), mas a rota não (a linha do UsageDaily não sabe a rota).
      expect((await estatisticas('90d', { tipo: 'provedor', id: 'pa' }, { agora: AGORA })).total).toBe(13);
      expect((await estatisticas('90d', { tipo: 'rota', id: '/v1/chat/completions' }, { agora: AGORA })).total).toBe(5);
    } finally {
      await db().statsDaily.deleteMany({ where: { exato: false } });
    }
  });

  it('janela só de dias sem detalhe: sucesso e latência não existem (null), e a tela é avisada', async () => {
    await db().$executeRawUnsafe('TRUNCATE "StatsDaily"');
    const hoje = inicioDoDiaEDoMes(AGORA, fuso).dia;
    await db().statsDaily.create({ data: { day: new Date(`${somarDias(hoje, -5)}T00:00:00Z`), keyId: 'k1', accountId: 'a1', model: 'opus', endpoint: '', providerId: 'pa', exato: false, requests: 10, inputTokens: 100n, costUsd: 1 } });
    const e = await estatisticas('30d', { tipo: 'tudo' }, { agora: AGORA });
    expect(e).toMatchObject({ total: 10, sucesso: null, p95: null, semDetalhe: true, exatoDesde: null });
  });
});
