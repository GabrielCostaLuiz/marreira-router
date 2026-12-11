import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/v1/usage/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { esquecerChaves } from './chave';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

async function chaveNova(nome: string) {
  const gerada = gerarChaveDeApi();
  const linha = await db().apiKey.create({ data: { name: nome, prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: {}, models: { mode: 'all' }, limits: {}, security: {} } });
  return { id: linha.id, valor: gerada.valor };
}

describe('GET /v1/usage', () => {
  it('mostra só o consumo da própria chave, e recusa sem chave', async () => {
    await db().$executeRawUnsafe('TRUNCATE "UsageDaily", "ApiKey" RESTART IDENTITY CASCADE');
    esquecerChaves();
    const minha = await chaveNova('minha');
    const outra = await chaveNova('outra');
    const day = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    for (const [keyId, accountId, requests] of [[minha.id, 'a', 2], [minha.id, 'b', 3], [outra.id, 'a', 50]] as const) {
      await db().usageDaily.create({ data: { day, keyId, accountId, model: 'modelo-a', requests, inputTokens: 100, outputTokens: 10, costUsd: 0.5, equivUsd: 1 } });
    }
    const resposta = await GET(new Request('http://router/v1/usage?days=40', { headers: { authorization: `Bearer ${minha.valor}` } }));
    expect(resposta.status).toBe(200);
    const corpo = await resposta.json();
    expect(corpo.data).toEqual([{ day: day.toISOString().slice(0, 10), model: 'modelo-a', requests: 5, input_tokens: 200, output_tokens: 20, cost_usd: 1, equivalent_usd: 2 }]);
    expect((await GET(new Request('http://router/v1/usage'))).status).toBe(401);
  });
});
