// Modelos contra o Postgres de teste: editar o catálogo, quem serve cada modelo, e o ciclo do modelo virtual (criar,
// renomear propagando para chaves e regras, recusar exclusão em uso, excluir tirando da lista das chaves).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import { anexosPorFormato } from '@/upstream';
import type { Ator } from './acao';
import { criarModeloVirtual, editarModeloDoCatalogo, editarModeloVirtual, esquemaDoModeloDoCatalogo, esquemaDoModeloVirtual, excluirModeloVirtual, listarCatalogo } from './modelos';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ator: Ator = { id: 'u1', nome: 'Paulo', email: 'p@x', papel: 'owner', ip: '127.0.0.1' } as Ator;
let chaveId = '';

beforeAll(async () => {
  await db().$executeRawUnsafe(
    'TRUNCATE "AuditLog", "PoolMember", "Pool", "ComboStage", "Combo", "VirtualModel", "Rule", "Model", "QuotaWindow", "Account", "Provider", "ApiKey", "DataKey", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['opus', 'sem-preco'] } });
  const { dados, dataKeyId } = await cofre().cifrarCredencial('a1', { apiKey: 'x' });
  await db().account.create({ data: { id: 'a1', providerId: 'cc', alias: 'principal', label: 'principal', credentials: Uint8Array.from(dados), dataKeyId } });
  await db().model.create({ data: { id: 'opus', name: 'Opus', family: 'claude', contextTokens: 200_000, priceInPerM: 5, priceOutPerM: 25, capabilities: ['tools'] } });
  await db().combo.create({ data: { id: 'dev', stages: { create: [{ position: 0, model: 'opus', target: { type: 'provider', id: 'cc' }, strategy: 'priority', advanceOn: [], timeoutS: 30, tries: 1 }] } } });
  const g = gerarChaveDeApi();
  chaveId = (await db().apiKey.create({ data: { name: 'notebook', prefix: g.prefixo, last4: g.ultimos4, hash: cofre().hashDaChaveDeApi(g.valor), scope: { providers: { cc: { mode: 'all' } } }, models: { mode: 'list', list: [], combos: [], forced: null }, limits: {}, security: {} } })).id;
});

afterAll(async () => {
  await db().$disconnect();
});

describe('catálogo', () => {
  it('lista quem serve cada modelo e os servidos sem preço', async () => {
    const c = await listarCatalogo();
    expect(c.modelos.map((m) => [m.id, m.servidoPor.map((p) => `${p.id} ${p.atendendo}/${p.total}`)])).toEqual([['opus', ['cc 1/1']]]);
    expect(c.semPreco.map((m) => m.id)).toEqual(['sem-preco']);
    // Cada provedor diz o que recebe com o modelo; aqui o catálogo está sem visão, então a imagem não entra.
    expect(c.modelos[0]!.servidoPor[0]!.anexos.imagem).toEqual([]);
  });

  it('editar troca preço, contexto e capacidades, e o proxy enxerga na hora', async () => {
    await editarModeloDoCatalogo('opus', esquemaDoModeloDoCatalogo.parse({ nome: 'Claude Opus', contexto: 1_000_000, precoEntrada: 4, precoSaida: 20, capacidades: ['tools', 'vision'] }), ator);
    expect((await obterFoto()).foto.modelos.find((m) => m.id === 'opus')).toMatchObject({ contexto: 1_000_000, precoEntrada: 4, capacidades: ['tools', 'vision'] });
    // Com a visão marcada, vale o que o motor leva ao provedor: 'opus' é um nome que ele não conhece.
    const servido = (await listarCatalogo()).modelos[0]!.servidoPor[0]!;
    expect(servido.anexos).toEqual(anexosPorFormato('claude', 'opus'));
    expect(() => esquemaDoModeloDoCatalogo.parse({ nome: 'x', contexto: 10, precoEntrada: 1, precoSaida: 1 })).toThrow(/1.000/);
  });
});

describe('modelos virtuais', () => {
  it('alvo combo dispensa o modelo; alvo de contas exige; nome precisa de mr/ e não pode ser de combo', async () => {
    expect(() => esquemaDoModeloVirtual.parse({ id: 'mr/x', alvos: [{ type: 'provider', id: 'cc' }] })).toThrow(/modelo entregue/);
    expect(() => esquemaDoModeloVirtual.parse({ id: 'opus', modelo: 'opus', alvos: [{ type: 'provider', id: 'cc' }] })).toThrow(/mr\//);
    await criarModeloVirtual(esquemaDoModeloVirtual.parse({ id: 'mr/dev', alvos: [{ type: 'combo', id: 'dev' }] }), ator);
    await criarModeloVirtual(esquemaDoModeloVirtual.parse({ id: 'mr/opus', modelo: 'opus', alvos: [{ type: 'accounts', ids: ['a1'] }, { type: 'combo', id: 'dev' }] }), ator);
    await expect(criarModeloVirtual(esquemaDoModeloVirtual.parse({ id: 'mr/opus', modelo: 'opus', alvos: [{ type: 'provider', id: 'cc' }] }), ator)).rejects.toThrow(/Já existe/);
    await expect(criarModeloVirtual(esquemaDoModeloVirtual.parse({ id: 'mr/fantasma', modelo: 'opus', alvos: [{ type: 'pool', id: 'nao-existe' }] }), ator)).rejects.toThrow(/não existe mais/);
    expect((await obterFoto()).foto.modelosVirtuais.map((v) => v.id).sort()).toEqual(['mr/dev', 'mr/opus']);
  });

  it('renomear leva junto a lista e o modelo fixo das chaves e a regra que troca o pedido por ele', async () => {
    await db().apiKey.update({ where: { id: chaveId }, data: { models: { mode: 'list', list: ['mr/opus', 'opus'], combos: [], forced: 'mr/opus' } } });
    const regra = await db().rule.create({ data: { name: 'tudo pro opus', position: 0, conditions: [], action: { tipo: 'route', para: 'mr/opus' } } });
    const r = await editarModeloVirtual('mr/opus', esquemaDoModeloVirtual.parse({ id: 'mr/claude', modelo: 'opus', alvos: [{ type: 'provider', id: 'cc' }] }), ator);
    expect(r).toEqual({ id: 'mr/claude', chaves: 1, regras: 1 });
    expect((await db().apiKey.findUnique({ where: { id: chaveId } }))?.models).toMatchObject({ list: ['mr/claude', 'opus'], forced: 'mr/claude' });
    expect((await db().rule.findUnique({ where: { id: regra.id } }))?.action).toEqual({ tipo: 'route', para: 'mr/claude' });
    expect(await db().virtualModel.findUnique({ where: { id: 'mr/opus' } })).toBeNull();
  });

  it('excluir: recusado se é modelo fixo ou destino de regra; livre, sai da lista das chaves', async () => {
    await expect(excluirModeloVirtual('mr/claude', ator)).rejects.toThrow(/modelo fixo da chave "notebook"; regra "tudo pro opus"/);
    await db().rule.deleteMany();
    await db().apiKey.update({ where: { id: chaveId }, data: { models: { mode: 'list', list: ['mr/claude', 'opus'], combos: [], forced: null } } });
    expect(await excluirModeloVirtual('mr/claude', ator)).toEqual({ chaves: 1 });
    expect((await db().apiKey.findUnique({ where: { id: chaveId } }))?.models).toMatchObject({ list: ['opus'] });
    expect(await db().auditLog.count({ where: { action: { startsWith: 'modelo-virtual.' } } })).toBe(4);
  });
});
