// Simulador contra o Postgres de teste: o mesmo plano do proxy, sem chamar provedor, com custo só da entrada e os
// exemplos montados com a configuração que existe.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { dadosDoSimulador, esquemaDaSimulacao, simulacaoDaUrl, simularRota } from './simulador';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ids = { ativa: '', revogada: '', comIp: '' };

async function novaChave(nome: string, extra: object = {}) {
  const g = gerarChaveDeApi();
  const k = await db().apiKey.create({
    data: {
      name: nome,
      prefix: g.prefixo,
      last4: g.ultimos4,
      hash: cofre().hashDaChaveDeApi(g.valor),
      scope: { providers: { fa: { mode: 'all' }, fb: { mode: 'all' } }, clientSelect: true },
      models: { mode: 'all' },
      limits: {},
      security: {},
      ...extra,
    },
  });
  return k.id;
}

beforeAll(async () => {
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "DataKey", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai', name: 'Falso A', kind: 'apikey', strategy: 'priority', models: ['modelo-a'] } });
  await db().provider.create({ data: { id: 'fb', upstreamId: 'claude', name: 'Falso B', kind: 'oauth', strategy: 'priority', models: ['modelo-a'] } });
  for (const [id, p, alias] of [['conta-fa', 'fa', 'paga'], ['conta-fb', 'fb', 'assinatura']] as const) {
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: 'x' });
    await db().account.create({ data: { id, providerId: p, alias, label: `Conta ${alias}`, plan: 'Pro', credentials: Uint8Array.from(dados), dataKeyId } });
  }
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: ['tools'], priceInPerM: 2, priceOutPerM: 8 } });
  await db().combo.create({
    data: {
      id: 'combo-x',
      stages: {
        create: [
          { position: 0, model: 'modelo-a', target: { type: 'provider', id: 'fb' }, strategy: 'priority', advanceOn: ['quota'], timeoutS: 30, tries: 1 },
          { position: 1, model: 'modelo-a', target: { type: 'provider', id: 'fa' }, strategy: 'priority', advanceOn: [], timeoutS: 30, tries: 1 },
        ],
      },
    },
  });
  ids.ativa = await novaChave('notebook');
  ids.revogada = await novaChave('antiga', { status: 'revoked' });
  ids.comIp = await novaChave('só do escritório', { security: { ips: ['203.0.113.0/24'] } });
  for (const id of ['conta-fa', 'conta-fb']) estadoVivo().esquecer(id);
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

const pedido = (extra: Partial<ReturnType<typeof esquemaDaSimulacao.parse>> = {}) => esquemaDaSimulacao.parse({ chave: ids.ativa, modelo: 'combo-x', tokens: 50_000, ...extra });

describe('simulador', () => {
  it('combo: a primeira candidata do primeiro estágio, assinatura sem custo e o equivalente pela API', async () => {
    const r = await simularRota(pedido());
    expect(r?.plano.bloqueio).toBeNull();
    expect(r?.escolhida).toMatchObject({ estagio: 0, ref: 'fb@assinatura', modelo: 'modelo-a', rotulo: 'Conta assinatura', plano: 'Pro', custoZero: true, custoDaEntradaUsd: 0, equivalenteDaEntradaUsd: 0.1 });
    expect(r?.plano.estagios).toHaveLength(2);
  });

  it('provedor explícito cobrado por uso: custo só da entrada', async () => {
    const r = await simularRota(pedido({ modelo: 'fa/modelo-a' }));
    expect(r?.escolhida).toMatchObject({ ref: 'fa@paga', custoZero: false, custoDaEntradaUsd: 0.1 });
  });

  it('recusas do proxy aparecem como bloqueio: chave revogada, seletor fora do alcance, IP fora da lista', async () => {
    expect((await simularRota(pedido({ chave: ids.revogada })))?.plano.bloqueio?.codigo).toBe('chave_revogada');
    expect((await simularRota(pedido({ chave: ids.comIp })))?.plano.bloqueio?.codigo).toBe('ip_recusado');
    expect((await simularRota(pedido({ chave: ids.comIp, ip: '203.0.113.9' })))?.plano.bloqueio).toBeNull();
    const r = await simularRota(pedido({ modelo: 'fb/modelo-a@nao-existe' }));
    expect(r?.escolhida).toBeNull();
    expect(await simularRota(pedido({ chave: 'id-que-nao-existe' }))).toBeNull();
    // Contexto maior que o do modelo: a conta sai do estágio com o motivo, e o pedido fica sem rota.
    const gigante = await simularRota(pedido({ tokens: 500_000 }));
    expect(gigante?.plano.bloqueio?.codigo).toBe('sem_rota');
    expect(gigante?.plano.estagios[0]?.excluidas[0]?.motivo).toMatch(/contexto de 100 mil tokens/);
  });

  it('não mexe no estado vivo: simular duas vezes dá a mesma rota e não registra nada', async () => {
    const a = await simularRota(pedido({ sessao: 'repo#1' }));
    const b = await simularRota(pedido({ sessao: 'repo#1' }));
    expect(a?.escolhida?.ref).toBe(b?.escolhida?.ref);
    expect(await db().requestLog.count()).toBe(0);
  });

  it('URL: sem chave ou modelo não simula; tokens e imagem vêm do texto', () => {
    expect(simulacaoDaUrl({ chave: 'k' })).toBeNull();
    expect(simulacaoDaUrl({ chave: 'k', modelo: ' combo-x ', tokens: '42000', imagem: '1' })).toMatchObject({ modelo: 'combo-x', tokens: 42_000, imagem: true, contas: '' });
    expect(simulacaoDaUrl({ chave: 'k', modelo: 'x', tokens: '-5' })).toBeNull();
  });

  it('exemplos e sugestões saem da configuração de verdade', async () => {
    const d = await dadosDoSimulador();
    expect(d.sugestoes.combos).toContain('combo-x');
    expect(d.sugestoes.diretos).toEqual(expect.arrayContaining(['fa/modelo-a', 'fb/modelo-a@assinatura']));
    expect(d.sugestoes.modelos).toContainEqual(expect.objectContaining({ id: 'modelo-a' }));
    expect(d.exemplos.map((e) => e.rotulo)).toEqual(expect.arrayContaining(['Combo combo-x', 'Conta específica', 'Chave revogada']));
    expect(d.padrao?.modelo).toBe('combo-x');
    expect(d.chaves[0]?.status).toBe('active');
  });
});
