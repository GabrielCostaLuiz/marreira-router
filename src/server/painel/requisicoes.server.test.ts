// Registro de requisições pelo painel, contra o Postgres de teste: cada filtro da URL e o detalhe com o rastro.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { celulaCsv, detalheDaRequisicao, filtrosDaUrl, listarRequisicoes, requisicoesEmCsv } from './requisicoes';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const base = { endpoint: '/v1/messages', stream: false, latencyMs: 100, trace: [] };

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "Account", "Provider", "ApiKey", "DataKey", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'glm', upstreamId: 'glm', name: 'GLM', kind: 'apikey', models: ['glm-5'] } });
  for (const [id, p, alias] of [['a1', 'cc', 'principal'], ['g1', 'glm', 'coding']] as const) {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId } });
  }
  await db().apiKey.create({ data: { id: 'k1', name: 'Notebook', prefix: 'mr_live_ab', last4: 'wxyz', hash: 'h', scope: {}, models: {}, limits: {}, security: {} } });
  const agora = Date.now();
  await db().requestLog.create({
    data: {
      ...base,
      id: 'req_ok',
      at: new Date(agora - 3000),
      keyId: 'k1',
      clientName: 'Claude Code',
      requestedModel: 'opus',
      status: 200,
      servedAccountId: 'a1',
      servedModel: 'opus',
      inputTokens: 100,
      outputTokens: 20,
      trace: [{ tipo: 'fim', estado: 'ok', titulo: 'Servida', detalhe: 'cc@principal' }],
    },
  });
  await db().requestLog.create({ data: { ...base, id: 'req_desvio', at: new Date(agora - 2000), keyId: 'k1', clientName: 'Codex', requestedModel: 'dev-pesado', status: 200, servedAccountId: 'g1', servedModel: 'glm-5' } });
  await db().requestAttempt.createMany({
    data: [
      { requestId: 'req_desvio', position: 0, stageIndex: 0, accountId: 'a1', model: 'opus', outcome: 'failed', status: 429, error: 'cota' },
      { requestId: 'req_desvio', position: 1, stageIndex: 1, accountId: 'g1', model: 'glm-5', outcome: 'ok', status: 200 },
    ],
  });
  await db().requestLog.create({ data: { ...base, id: 'req_bloq', at: new Date(agora - 1000), clientName: 'curl', requestedModel: 'opus', status: 403, blockReason: 'IP fora da lista' } });
  await db().requestLog.create({ data: { ...base, id: 'req_5xx', at: new Date(agora), clientName: 'curl', requestedModel: 'glm-5', status: 503, blockReason: 'falha_5xx' } });
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

const ids = async (params: Record<string, string>) => (await listarRequisicoes(filtrosDaUrl(params))).requisicoes.map((r) => r.id);

describe('lista', () => {
  it('filtros de status, chave, provedor e busca (com a conta pelo nome)', async () => {
    expect(await ids({})).toEqual(['req_5xx', 'req_bloq', 'req_desvio', 'req_ok']);
    expect(await ids({ status: 'sucesso' })).toEqual(['req_desvio', 'req_ok']);
    expect(await ids({ status: 'desvio' })).toEqual(['req_desvio']);
    expect(await ids({ status: 'bloqueadas' })).toEqual(['req_bloq']);
    expect(await ids({ status: 'falharam' })).toEqual(['req_5xx']);
    expect(await ids({ chave: 'k1' })).toEqual(['req_desvio', 'req_ok']);
    expect(await ids({ provedor: 'glm' })).toEqual(['req_desvio']);
    expect(await ids({ q: 'cc@principal' })).toEqual(['req_ok']);
    expect(await ids({ q: 'codex' })).toEqual(['req_desvio']);
    expect(await ids({ status: 'qualquer-coisa' })).toHaveLength(4);
  });

  it('cada linha traz a conta pelo nome, as tentativas (sem os pulos) e o motivo do bloqueio', async () => {
    const { requisicoes, total } = await listarRequisicoes(filtrosDaUrl({}));
    expect(total).toBe(4);
    const porId = new Map(requisicoes.map((r) => [r.id, r]));
    expect(porId.get('req_desvio')).toMatchObject({ conta: 'glm@coding', tentativas: 2, chave: 'Notebook' });
    expect(porId.get('req_bloq')).toMatchObject({ conta: null, motivoDoBloqueio: 'IP fora da lista', chave: 'sem chave' });
  });
});

describe('detalhe', () => {
  it('rastro, tentativas com a conta e a chave mascarada', async () => {
    const d = await detalheDaRequisicao('req_desvio');
    expect(d?.chave).toEqual({ id: 'k1', nome: 'Notebook', mascara: 'mr_live_ab…wxyz' });
    expect(d?.tentativas.map((t) => [t.conta, t.resultado, t.status])).toEqual([
      ['cc@principal', 'failed', 429],
      ['glm@coding', 'ok', 200],
    ]);
    expect((await detalheDaRequisicao('req_ok'))?.rastro).toEqual([{ tipo: 'fim', estado: 'ok', titulo: 'Servida', detalhe: 'cc@principal' }]);
    expect(await detalheDaRequisicao('nao-existe')).toBeNull();
  });
});

describe('CSV', () => {
  it('escapa aspas, vírgula e quebra; neutraliza o que a planilha leria como fórmula', () => {
    expect(celulaCsv('simples')).toBe('simples');
    expect(celulaCsv('a,b')).toBe('"a,b"');
    expect(celulaCsv('diz "oi"')).toBe('"diz ""oi"""');
    expect(celulaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celulaCsv('-1+2')).toBe("'-1+2");
    expect(celulaCsv(null)).toBe('');
  });

  it('cabeçalho e uma linha por requisição dos filtros', async () => {
    const csv = await requisicoesEmCsv(filtrosDaUrl({ status: 'desvio' }), 'pt-BR');
    const linhas = csv.trim().split('\r\n');
    expect(linhas[0]).toMatch(/^id,quando,cliente,chave,pedido,conta/);
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toMatch(/^req_desvio,.*,Codex,Notebook,dev-pesado,glm@coding,glm-5,200,2,/);
    expect(linhas[0]).toMatch(/tokens_escrita_cache,compressao,tokens_economizados,economizado_usd$/);
    expect(linhas[1]!.split(',')).toHaveLength(linhas[0]!.split(',').length);
  });
});
