// Combos pelo painel, contra o Postgres de teste: estágio sem conta que sirva o modelo é recusado, renomear leva junto
// tudo que cita o combo, e excluir nunca deixa chave, modelo virtual ou regra apontando para o nada.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto, obterFoto } from '@/server/foto';
import type { Ator } from './acao';
import { alternarCombo, comboParaEditar, criarCombo, duplicarCombo, editarCombo, esquemaFormularioDoCombo, excluirCombo, listarCombos, type FormularioDoCombo } from './combos';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ATOR: Ator = { id: 'u1', nome: 'Dono', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '10.0.0.1' };

async function conta(id: string, providerId: string, alias: string, status: 'ok' | 'paused' = 'ok') {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: `segredo-${id}` });
  await db().account.create({ data: { id, providerId, alias, label: alias, status, credentials: Uint8Array.from(dados), dataKeyId } });
}

const estagio = (extra: Partial<FormularioDoCombo['estagios'][number]> = {}) => ({
  modelo: 'opus',
  alvo: { type: 'provider' as const, id: 'pa' },
  estrategia: 'quota' as const,
  avancaEm: ['quota' as const, '5xx' as const],
  timeoutS: 90,
  tentativas: 2,
  sticky: false,
  ...extra,
});

const combo = (extra: Partial<FormularioDoCombo> = {}): FormularioDoCombo =>
  esquemaFormularioDoCombo.parse({ nome: 'dev-pesado', descricao: '', ativo: true, estagios: [estagio(), estagio({ modelo: 'glm', alvo: { type: 'pool', id: 'baratos' } })], ...extra });

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "PoolMember", "Pool", "ComboStage", "Combo", "VirtualModel", "Rule", "Model", "Account", "Provider", "ApiKey", "AuditLog", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().provider.create({ data: { id: 'pa', upstreamId: 'openai-compatible-chat-pa', name: 'Provedor A', kind: 'oauth', models: ['opus'] } });
  await db().provider.create({ data: { id: 'pb', upstreamId: 'openai-compatible-chat-pb', name: 'Provedor B', kind: 'apikey', models: ['glm'] } });
  await conta('a1', 'pa', 'um');
  await conta('a2', 'pa', 'dois', 'paused');
  await conta('b1', 'pb', 'tres');
  await db().pool.create({ data: { id: 'baratos', name: 'Baratos', members: { create: [{ accountId: 'b1', position: 0 }] } } });
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('economia de tokens do combo', () => {
  const compressao = { modo: 'aplicar', perfil: 'equilibrado', concisa: 'herdar' } as const;
  const naFoto = async (id: string) => {
    invalidarFoto();
    return (await obterFoto()).opcoesDosCombos.get(id)?.compressao;
  };

  it('nasce herdando; o que foi escolhido chega ao proxy e sobrevive a renomear e duplicar', async () => {
    await criarCombo(combo(), ATOR);
    expect(await naFoto('dev-pesado')).toEqual({ modo: 'herdar', perfil: 'herdar', concisa: 'herdar' });
    await editarCombo('dev-pesado', combo({ nome: 'dev-leve', compressao }), ATOR);
    expect(await naFoto('dev-leve')).toEqual(compressao);
    expect((await comboParaEditar('dev-leve'))?.formulario.compressao).toEqual(compressao);
    const { id } = await duplicarCombo('dev-leve', ATOR);
    expect(await naFoto(id)).toEqual(compressao);
    const audit = await db().auditLog.findFirst({ where: { action: 'combo.renomeado' } });
    expect(audit?.before).toMatchObject({ compressao: { modo: 'herdar' } });
    expect(audit?.after).toMatchObject({ compressao: { modo: 'aplicar' } });
  });
});

describe('criar', () => {
  it('grava os estágios na ordem, sem portão no último, e entra na foto do proxy', async () => {
    await criarCombo(combo(), ATOR);
    const estagios = await db().comboStage.findMany({ orderBy: { position: 'asc' } });
    expect(estagios.map((e) => [e.model, e.advanceOn])).toEqual([
      ['opus', ['quota', '5xx']],
      ['glm', []],
    ]);
    expect((await db().combo.findUniqueOrThrow({ where: { id: 'dev-pesado' } })).kind).toBe('hybrid');
    invalidarFoto();
    expect((await obterFoto()).foto.combos.map((c) => c.id)).toEqual(['dev-pesado']);
  });

  it('recusa estágio sem conta que sirva o modelo, nome repetido e nome que esconderia um modelo', async () => {
    await expect(criarCombo(combo({ estagios: [estagio({ modelo: 'glm' })] }), ATOR)).rejects.toThrow(/estágio 1: nenhuma conta do alvo serve glm/);
    await expect(criarCombo(combo({ estagios: [estagio({ alvo: { type: 'pool', id: 'sumiu' } })] }), ATOR)).rejects.toThrow(/pool não existe/);
    await criarCombo(combo(), ATOR);
    await expect(criarCombo(combo(), ATOR)).rejects.toThrow(/Já existe o combo/);
    await db().model.create({ data: { id: 'claude-x', name: 'Claude X', family: 'claude', contextTokens: 1000, priceInPerM: 1, priceOutPerM: 1, capabilities: [] } });
    await expect(criarCombo(combo({ nome: 'claude-x' }), ATOR)).rejects.toThrow(/modelo do catálogo/);
  });
});

describe('renomear e excluir', () => {
  beforeEach(async () => {
    await criarCombo(combo(), ATOR);
    await db().apiKey.create({
      data: { id: 'k1', name: 'Notebook', prefix: 'mr_live_x', last4: 'aaaa', hash: 'h1', scope: {}, models: { mode: 'list', list: [], combos: ['dev-pesado'], forced: 'dev-pesado' }, limits: {}, security: {} },
    });
  });

  it('renomear leva junto chaves, modelos virtuais e regras', async () => {
    await db().virtualModel.create({ data: { id: 'mr/pesado', targets: [{ type: 'combo', id: 'dev-pesado' }] } });
    await db().rule.create({ data: { name: 'Noite', position: 0, conditions: [{ campo: 'time', op: 'between', valor: { de: '22:00', ate: '06:00', dias: [0, 1, 2, 3, 4, 5, 6] } }], action: { tipo: 'route', para: 'dev-pesado' } } });
    await editarCombo('dev-pesado', combo({ nome: 'pesado', ativo: false }), ATOR);
    expect(await db().combo.count({ where: { id: 'dev-pesado' } })).toBe(0);
    expect(await db().comboStage.count({ where: { comboId: 'pesado' } })).toBe(2);
    expect((await db().apiKey.findUniqueOrThrow({ where: { id: 'k1' } })).models).toMatchObject({ combos: ['pesado'], forced: 'pesado' });
    expect((await db().virtualModel.findUniqueOrThrow({ where: { id: 'mr/pesado' } })).targets).toEqual([{ type: 'combo', id: 'pesado' }]);
    expect((await db().rule.findFirstOrThrow()).action).toEqual({ tipo: 'route', para: 'pesado' });
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'combo.renomeado' } });
    expect(auditoria.detail).toMatch(/era dev-pesado; 3 citações atualizadas/);
  });

  it('excluir tira das chaves (o fixo vira nenhum) e recusa se for destino de modelo virtual', async () => {
    await db().virtualModel.create({ data: { id: 'mr/pesado', targets: [{ type: 'combo', id: 'dev-pesado' }] } });
    await expect(excluirCombo('dev-pesado', ATOR)).rejects.toThrow(/modelo virtual mr\/pesado/);
    await db().virtualModel.deleteMany();
    expect(await excluirCombo('dev-pesado', ATOR)).toEqual({ chaves: 1 });
    expect((await db().apiKey.findUniqueOrThrow({ where: { id: 'k1' } })).models).toMatchObject({ combos: [], forced: null });
    expect(await db().comboStage.count()).toBe(0);
  });

  it('duplicar nasce desligado com nome livre; alternar liga e desliga', async () => {
    expect(await duplicarCombo('dev-pesado', ATOR)).toEqual({ id: 'dev-pesado-copia' });
    expect(await duplicarCombo('dev-pesado', ATOR)).toEqual({ id: 'dev-pesado-copia-2' });
    expect((await db().combo.findUniqueOrThrow({ where: { id: 'dev-pesado-copia' } })).active).toBe(false);
    await alternarCombo('dev-pesado-copia', true, ATOR);
    expect((await db().combo.findUniqueOrThrow({ where: { id: 'dev-pesado-copia' } })).active).toBe(true);
  });
});

describe('leitura', () => {
  it('lista com contas atendendo por estágio (pausada não conta), uso e desvios de 24 h; editar traz quem usa', async () => {
    await criarCombo(combo(), ATOR);
    await db().requestLog.create({ data: { id: 'r1', endpoint: '/v1/messages', requestedModel: 'dev-pesado', comboId: 'dev-pesado', status: 200, servedAccountId: 'b1', stream: false, latencyMs: 9, trace: [] } });
    await db().requestAttempt.createMany({
      data: [
        { requestId: 'r1', position: 0, stageIndex: 0, accountId: 'a1', model: 'opus', outcome: 'failed', status: 429 },
        { requestId: 'r1', position: 1, stageIndex: 1, accountId: 'b1', model: 'glm', outcome: 'ok', status: 200 },
      ],
    });
    const [c] = await listarCombos();
    expect(c).toMatchObject({ id: 'dev-pesado', tipo: 'hybrid', requisicoes24h: 1, desvios24h: 1 });
    expect(c!.estagios).toEqual([
      { modelo: 'opus', contas: 2, atendendo: 1 },
      { modelo: 'glm', contas: 1, atendendo: 1 },
    ]);
    const e = await comboParaEditar('dev-pesado');
    expect(e?.formulario.estagios[0]).toMatchObject({ modelo: 'opus', avancaEm: ['quota', '5xx'] });
  });
});
