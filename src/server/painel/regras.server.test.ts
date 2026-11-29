// Regras contra o Postgres de teste: criar no fim da fila, editar, ligar/desligar, mover, excluir, contar quantas
// requisições cada uma afetou pelo rastro, e o planejador do proxy enxergando a mudança na hora.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';
import type { Ator } from './acao';
import { alternarRegra, criarRegra, editarRegra, esquemaDaRegra, excluirRegra, listarRegras, moverRegra } from './regras';

const ator: Ator = { id: 'u1', nome: 'Paulo', email: 'p@x', papel: 'owner', ip: '127.0.0.1' } as Ator;
const ids: string[] = [];

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "AuditLog", "RequestAttempt", "RequestLog", "Rule", "ApiKey", "Settings" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await db().$disconnect();
});

const regra = (extra: object = {}) =>
  esquemaDaRegra.parse({
    nome: 'Claude Code no combo',
    condicoes: [{ campo: 'client', op: 'contains', valor: 'claude-cli' }],
    acao: { tipo: 'route', para: 'dev-pesado' },
    ...extra,
  });

describe('regras', () => {
  it('cria no fim da fila, na ordem; o proxy enxerga na hora', async () => {
    ids.push((await criarRegra(regra(), ator)).id);
    ids.push((await criarRegra(regra({ nome: 'Contexto grande', condicoes: [{ campo: 'input_tokens', op: 'gt', valor: 150_000 }], acao: { tipo: 'filter', capacidades: [], contextoMinimo: 'pedido' } }), ator)).id);
    ids.push((await criarRegra(regra({ nome: 'Noite no barato', condicoes: [{ campo: 'time', op: 'between', valor: { de: '22:00', ate: '06:00' } }], acao: { tipo: 'prefer', seletor: ['tag:barato'] } }), ator)).id);
    expect((await obterFoto()).foto.regras.map((r) => r.nome)).toEqual(['Claude Code no combo', 'Contexto grande', 'Noite no barato']);
  });

  it('a forma é a do motor: condição de chave que não existe é recusada; sem condição não passa', async () => {
    await expect(criarRegra(regra({ condicoes: [{ campo: 'key', op: 'in', valor: ['chave-fantasma'] }] }), ator)).rejects.toThrow(/não existe mais/);
    expect(() => regra({ condicoes: [] })).toThrow();
    expect(() => regra({ condicoes: [{ campo: 'time', op: 'between', valor: { de: '25:00', ate: '06:00' } }] })).toThrow(/HH:MM/);
  });

  it('editar, desligar e mover; a auditoria leva antes e depois', async () => {
    await editarRegra(ids[0]!, regra({ nome: 'Claude Code no combo rápido', acao: { tipo: 'route', para: 'rapido' } }), ator);
    await alternarRegra(ids[1]!, false, ator);
    await moverRegra(ids[2]!, -1, ator);
    await moverRegra(ids[0]!, -1, ator); // já é a primeira: nada muda
    const foto = (await obterFoto()).foto;
    expect(foto.regras.map((r) => [r.nome, r.ativa])).toEqual([
      ['Claude Code no combo rápido', true],
      ['Noite no barato', true],
      ['Contexto grande', false],
    ]);
    expect((await db().auditLog.findFirst({ where: { action: 'regra.editada' } }))?.before).toMatchObject({ acao: { tipo: 'route', para: 'dev-pesado' } });
  });

  it('conta as requisições que cada regra afetou em 24 h, pelo rastro', async () => {
    // Rastro de antes do `regraId`: só o título, em português.
    const passo = (titulo: string, estado = 'info') => ({ tipo: 'regra', estado, titulo, detalhe: '' });
    const log = (id: string, trace: object[], horasAtras = 1) =>
      db().requestLog.create({ data: { id, at: new Date(Date.now() - horasAtras * 3_600_000), endpoint: '/v1/messages', requestedModel: 'x', stream: false, latencyMs: 1, status: 200, trace } });
    await log('r1', [passo('Regra: Claude Code no combo rápido'), passo('Regra: Noite no barato')]);
    await log('r2', [passo('Regra: Claude Code no combo rápido')]);
    await log('r3', [passo('Regra: Noite no barato', 'skip')]);
    await log('r4', [passo('Regra: Claude Code no combo rápido')], 30);
    const l = await listarRegras();
    expect(l.regras.map((r) => [r.nome, r.vezes24h])).toEqual([
      ['Claude Code no combo rápido', 2],
      ['Noite no barato', 1],
      ['Contexto grande', 0],
    ]);
    expect(l.regras.every((r) => r.valida)).toBe(true);

    // Rastro com `regraId`: vale o id, em qualquer idioma e mesmo com a regra renomeada. Os dois formatos se somam.
    const id = l.regras[0]!.id;
    await log('r5', [{ ...passo('Rule: an old name'), regraId: id }]);
    await log('r6', [{ ...passo('Rule: an old name', 'skip'), regraId: id }]);
    await log('r7', [{ ...passo('Regra: Noite no barato'), regraId: 'regra-excluida' }]);
    expect((await listarRegras()).regras.map((r) => r.vezes24h)).toEqual([3, 1, 0]);
  });

  it('excluir some da fila do proxy', async () => {
    await excluirRegra(ids[2]!, ator);
    expect((await obterFoto()).foto.regras.map((r) => r.nome)).toEqual(['Claude Code no combo rápido', 'Contexto grande']);
  });
});
