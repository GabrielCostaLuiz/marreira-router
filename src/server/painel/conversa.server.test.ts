// Conversa de teste do Simulador contra o provedor de mentira: passa pelo pipeline inteiro do proxy com a chave
// escolhida pelo id (sem o valor dela) e devolve o que o registro anotou.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { zerarLimitador } from '@/server/proxy/limitador';
import { descarregarRegistros } from '@/server/proxy/registro';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { iniciarProvedorFalso, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import type { Ator } from './acao';
import { AGENTE_DA_CONVERSA, conversarDeTeste } from './conversa';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const dono: Ator = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '127.0.0.1' };
let provedor: ProvedorFalso;

async function chave(nome: string, status: 'active' | 'revoked', escopo: object) {
  const g = gerarChaveDeApi();
  const k = await db().apiKey.create({
    data: { name: nome, status, prefix: g.prefixo, last4: g.ultimos4, hash: cofre().hashDaChaveDeApi(g.valor), scope: escopo, models: { mode: 'all' }, limits: {}, security: {} },
  });
  return k.id;
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "Account", "Provider", "ApiKey", "Model", "Settings" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', models: ['modelo-a'], config: { baseUrl: `${provedor.url}/v1` } } });
  const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-boa', { apiKey: 'chave-boa' });
  await db().account.create({ data: { id: 'conta-boa', providerId: 'fa', alias: 'boa', label: 'boa', credentials: Uint8Array.from(dados), dataKeyId } });
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: [], priceInPerM: 1, priceOutPerM: 2 } });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  estadoVivo().esquecer('conta-boa');
  provedor.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await provedor.fechar();
  await db().$disconnect();
});

describe('conversa de teste', () => {
  it('passa pelo roteador com a chave escolhida e volta com o que o registro anotou', async () => {
    const id = await chave('teste', 'active', { providers: { fa: { mode: 'all' } }, clientSelect: true });
    const r = await conversarDeTeste({ chave: id, modelo: 'fa/modelo-a', mensagens: [{ papel: 'user', texto: 'oi' }] }, dono);
    expect(r).toMatchObject({ ok: true, status: 200, texto: 'Olá mundo', conta: 'fa@boa', modeloServido: 'modelo-a' });
    expect(r.entrada).toBeGreaterThan(0);
    expect(r.rastro.length).toBeGreaterThan(0);
    const log = await db().requestLog.findUniqueOrThrow({ where: { id: r.requisicaoId! } });
    expect(log).toMatchObject({ keyId: id, userAgent: AGENTE_DA_CONVERSA, stream: false });
    // o histórico segue para o provedor como a conversa inteira
    await conversarDeTeste({ chave: id, modelo: 'fa/modelo-a', mensagens: [{ papel: 'user', texto: 'oi' }, { papel: 'assistant', texto: 'Olá mundo' }, { papel: 'user', texto: 'e aí?' }] }, dono);
    expect(provedor.pedidos.at(-1)?.corpo.messages).toHaveLength(3);
  });

  it('respeita o escopo da chave: fora do alcance volta a recusa que o cliente receberia', async () => {
    const id = await chave('sem-alcance', 'active', { providers: {}, clientSelect: false });
    const r = await conversarDeTeste({ chave: id, modelo: 'fa/modelo-a', mensagens: [{ papel: 'user', texto: 'oi' }] }, dono);
    expect(r.ok).toBe(false);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.texto.length).toBeGreaterThan(0);
    expect(r.conta).toBeNull();
  });

  it('chave revogada é recusada antes de chamar o roteador', async () => {
    const id = await chave('velha', 'revoked', { providers: { fa: { mode: 'all' } } });
    await expect(conversarDeTeste({ chave: id, modelo: 'fa/modelo-a', mensagens: [{ papel: 'user', texto: 'oi' }] }, dono)).rejects.toThrow('chave ativa');
    expect(provedor.pedidos).toHaveLength(0);
  });
});
