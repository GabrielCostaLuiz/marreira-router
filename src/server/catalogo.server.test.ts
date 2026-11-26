// Completar o catálogo de modelos contra o Postgres de teste: cria só o que falta e só com preço conhecido, nunca
// sobrescreve o que já está lá, e a foto do proxy enxerga o preço na hora.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { completarCatalogo } from '@/server/catalogo';
import { db } from '@/server/db';
import { obterFoto } from '@/server/foto';

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Model", "Account", "Provider", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'cc', upstreamId: 'claude', name: 'Claude Code', kind: 'oauth', models: ['claude-opus-4-6', 'claude-sonnet-4-6', 'modelo-inventado-xyz'] } });
  await db().provider.create({ data: { id: 'meu', upstreamId: 'openai-compatible-chat-meu', name: 'Compatível', kind: 'apikey', models: ['*'] } });
  // Preço editado no painel: completar não pode trocar.
  await db().model.create({ data: { id: 'claude-sonnet-4-6', name: 'Sonnet (meu preço)', family: 'claude', contextTokens: 200_000, priceInPerM: 2, priceOutPerM: 10, capabilities: ['tools'] } });
});

afterAll(async () => {
  await db().$disconnect();
});

describe('completar o catálogo de modelos', () => {
  it('cria o que falta com a referência do motor; sem preço conhecido fica de fora; "*" é ignorado', async () => {
    const r = await completarCatalogo();
    expect(r).toEqual({ criados: ['claude-opus-4-6'], semPreco: ['modelo-inventado-xyz'] });
    const opus = await db().model.findUnique({ where: { id: 'claude-opus-4-6' } });
    expect(opus).toMatchObject({ family: 'claude', contextTokens: 1_000_000, capabilities: ['tools', 'vision', 'reasoning'] });
    expect(Number(opus?.priceInPerM)).toBe(5);
    expect((await obterFoto()).foto.modelos.find((m) => m.id === 'claude-opus-4-6')?.precoSaida).toBe(25);
  });

  it('não sobrescreve o que já existe, e rodar de novo não cria nada', async () => {
    expect(await completarCatalogo()).toEqual({ criados: [], semPreco: ['modelo-inventado-xyz'] });
    const sonnet = await db().model.findUnique({ where: { id: 'claude-sonnet-4-6' } });
    expect(sonnet?.name).toBe('Sonnet (meu preço)');
    expect(Number(sonnet?.priceInPerM)).toBe(2);
  });
});
