// Buscador e testador de modelos contra o provedor de mentira: a lista ao vivo sai com a credencial da conta escolhida
// (e fica guardada; falha não fica), o teste chama o modelo sem mexer no estado da conta, e acrescentar grava na hora
// com auditoria.
import { randomBytes } from 'node:crypto';
import { ZodError } from 'zod';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerCredencial } from '@/server/proxy/credenciais';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { itemDoCatalogo } from '@/upstream/catalogo';
import { iniciarProvedorFalso, MODELO_SERVIDO, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import { Recusa, type Ator } from './acao';
import { acrescentarModelo, esquecerListasDeModelos, modelosDeTodosOsProvedores, modelosDoProvedor, removerModelo, restaurarModelo, testarModelo } from './modelos-do-provedor';
import { detalheDoProvedor } from './provedores';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const dono: Ator = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '127.0.0.1' };
let provedor: ProvedorFalso;

async function conta(id: string, providerId: string, alias: string, apiKey: string, status: 'ok' | 'paused' = 'ok') {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId, alias, label: alias, status, credentials: Uint8Array.from(dados), dataKeyId } });
}

const pedidosDeLista = () => provedor.pedidos.filter((p) => p.caminho === '/v1/models');
const statusVivo = async (id: string) => {
  invalidarFoto();
  return estadoVivo().sobrepor((await obterFoto()).foto, Date.now()).contas.find((c) => c.id === id)?.status;
};

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "Account", "Provider", "Model", "AuditLog", "Settings" RESTART IDENTITY CASCADE');
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  const config = { baseUrl: `${provedor.url}/v1` };
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', models: ['modelo-a', 'manual-x'], config } });
  await db().provider.create({ data: { id: 'fb', upstreamId: 'openai-compatible-chat-fb', name: 'Falso B', kind: 'apikey', models: [], config } });
  await conta('pausada', 'fa', 'pausada', 'chave-pausada', 'paused');
  await conta('boa', 'fa', 'boa', 'chave-boa');
  await conta('erro', 'fa', 'erro', 'chave-erro-401');
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: [], priceInPerM: 1, priceOutPerM: 2 } });
  for (const id of ['pausada', 'boa', 'erro']) estadoVivo().esquecer(id);
  invalidarFoto();
  esquecerCredencial();
  esquecerListasDeModelos();
  provedor.pedidos.length = 0;
});

afterAll(async () => {
  await provedor.fechar();
  await db().$disconnect();
});

describe('lista de modelos', () => {
  it('pergunta ao provedor pela primeira conta ativa, com a chave dela, e junta com os já servidos', async () => {
    const r = await modelosDoProvedor('fa');
    expect(r.aoVivo).toEqual({ tipo: 'ok', total: 2, conta: 'fa@boa' });
    expect(r.contaPadrao).toEqual({ id: 'boa', ref: 'fa@boa' });
    expect(r.contas.map((c) => c.ref)).toEqual(['fa@pausada', 'fa@boa', 'fa@erro']);
    expect(pedidosDeLista()).toHaveLength(1);
    expect(pedidosDeLista()[0]!.cabecalhos.authorization).toBe('Bearer chave-boa');
    // Servidos primeiro; o acrescentado à mão que ninguém lista também aparece (para dar para testar).
    expect(r.modelos).toEqual([
      { id: 'manual-x', nome: null, contexto: null, origem: 'manual', servido: true, removido: false, servico: null },
      { id: 'modelo-a', nome: 'Modelo A', contexto: 100_000, origem: 'ao-vivo', servido: true, removido: false, servico: null },
      { id: 'modelo-novo', nome: 'Modelo Novo', contexto: 32_000, origem: 'ao-vivo', servido: false, removido: false, servico: null },
    ]);
  });

  it('guarda a lista por conta; "renovar" pergunta de novo', async () => {
    await modelosDoProvedor('fa');
    await modelosDoProvedor('fa');
    expect(pedidosDeLista()).toHaveLength(1);
    await modelosDoProvedor('fa', { renovar: true });
    expect(pedidosDeLista()).toHaveLength(2);
  });

  it('a conta escolhida que falha diz o motivo, fica com os servidos, e a falha não fica guardada', async () => {
    const r = await modelosDoProvedor('fa', { contaId: 'erro' });
    expect(r.aoVivo).toMatchObject({ tipo: 'falhou', conta: 'fa@erro' });
    expect(r.aoVivo.tipo === 'falhou' && r.aoVivo.mensagem).toMatch(/^401/);
    expect(r.modelos.map((m) => m.id)).toEqual(['manual-x', 'modelo-a']);
    await modelosDoProvedor('fa', { contaId: 'erro' });
    expect(pedidosDeLista()).toHaveLength(2);
  });

  it('conta de outro provedor é recusada; provedor sem conta fica no catálogo', async () => {
    await expect(modelosDoProvedor('fb', { contaId: 'boa' })).rejects.toThrow(Recusa);
    const r = await modelosDoProvedor('fb');
    expect(r).toMatchObject({ aoVivo: { tipo: 'sem-conta' }, contaPadrao: null, modelos: [] });
    expect(pedidosDeLista()).toHaveLength(0);
  });

  it('todos os provedores de uma vez', async () => {
    const r = await modelosDeTodosOsProvedores();
    expect(r.map((g) => [g.provedorId, g.aoVivo.tipo])).toEqual([
      ['fa', 'ok'],
      ['fb', 'sem-conta'],
    ]);
  });
});

describe('testar um modelo', () => {
  it('manda o pedido mínimo àquele modelo pela conta escolhida e diz o que o provedor serviu', async () => {
    const r = await testarModelo('fa', { modelo: 'modelo-novo', contaId: 'boa' }, dono);
    expect(r).toMatchObject({ ok: true, modelo: 'modelo-novo', conta: 'fa@boa', modeloServido: MODELO_SERVIDO });
    const pedido = provedor.pedidos.find((p) => p.caminho === '/v1/chat/completions')!;
    expect(pedido.corpo).toMatchObject({ model: 'modelo-novo', max_tokens: 1 });
    expect(pedido.cabecalhos.authorization).toBe('Bearer chave-boa');
    const auditoria = await db().auditLog.findMany();
    expect(auditoria.map((a) => [a.action, a.target])).toEqual([['modelo.testado', 'fa/modelo-novo']]);
  });

  it('falha do modelo volta com o status e NÃO mexe na conta (nem 429, nem 401)', async () => {
    const r = await testarModelo('fa', { modelo: 'erro-429' }, dono);
    expect(r).toMatchObject({ ok: false, status: 429, conta: 'fa@boa' });
    expect(await statusVivo('boa')).toBe('ok');
    const r401 = await testarModelo('fa', { modelo: 'modelo-a', contaId: 'erro' }, dono);
    expect(r401).toMatchObject({ ok: false, status: 401, conta: 'fa@erro' });
    expect(await statusVivo('erro')).toBe('ok');
  });

  it('sem conta, ou com id de modelo inválido, recusa antes de chamar', async () => {
    await expect(testarModelo('fb', { modelo: 'qualquer' }, dono)).rejects.toThrow(/nenhuma conta/);
    await expect(testarModelo('fa', { modelo: 'com espaço' }, dono)).rejects.toThrow(ZodError);
    expect(provedor.pedidos).toHaveLength(0);
  });
});

describe('acrescentar um modelo', () => {
  it('grava na lista servida na hora, audita com antes e depois, e repetir não muda nada', async () => {
    expect(await acrescentarModelo('fa', { modelo: ' modelo-novo ' }, dono)).toEqual({ modelo: 'modelo-novo', jaServido: false });
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'fa' } })).models).toEqual(['modelo-a', 'manual-x', 'modelo-novo']);
    expect(await acrescentarModelo('fa', { modelo: 'modelo-novo' }, dono)).toEqual({ modelo: 'modelo-novo', jaServido: true });
    const auditoria = await db().auditLog.findMany();
    expect(auditoria).toHaveLength(1);
    expect(auditoria[0]).toMatchObject({ action: 'provedor.modelo-acrescentado', target: 'Falso A', detail: 'modelo-novo', after: { modelos: ['modelo-a', 'manual-x', 'modelo-novo'] } });
    // A lista seguinte já mostra o modelo como servido.
    expect((await modelosDoProvedor('fa')).modelos.find((m) => m.id === 'modelo-novo')?.servido).toBe(true);
  });

  it('recusa id com espaço e provedor que não existe', async () => {
    await expect(acrescentarModelo('fa', { modelo: 'a b' }, dono)).rejects.toThrow(ZodError);
    await expect(acrescentarModelo('nao-existe', { modelo: 'x' }, dono)).rejects.toThrow(Recusa);
  });
});

describe('remover um modelo (lixeira do cartão)', () => {
  // Um provedor do catálogo (DeepSeek): os modelos do motor aparecem no cartão mesmo desligados.
  const [servido, desligado] = itemDoCatalogo('deepseek')!.modelos.map((m) => m.id);
  const cartao = async () => (await detalheDoProvedor('ds'))!.modelos.map((m) => [m.id, m.ligado]);
  const listas = async () => db().provider.findUniqueOrThrow({ where: { id: 'ds' }, select: { models: true, hiddenModels: true } });

  beforeEach(async () => {
    await db().provider.create({ data: { id: 'ds', upstreamId: 'deepseek', name: 'DeepSeek', kind: 'apikey', models: [servido!] } });
  });

  it('tira do provedor e some do cartão mesmo vindo do catálogo; desfazer devolve como estava', async () => {
    expect(await cartao()).toContainEqual([servido, true]);
    expect(await removerModelo('ds', { modelo: servido! }, dono)).toEqual({ modelo: servido, estavaServido: true });
    expect(await listas()).toEqual({ models: [], hiddenModels: [servido] });
    expect((await cartao()).map(([id]) => id)).not.toContain(servido);
    // O buscador ainda acha, marcado como removido, para dar para acrescentar de novo.
    expect((await modelosDoProvedor('ds')).modelos.find((m) => m.id === servido)).toMatchObject({ servido: false, removido: true });
    await restaurarModelo('ds', { modelo: servido!, servir: true }, dono);
    expect(await listas()).toEqual({ models: [servido], hiddenModels: [] });
    expect(await cartao()).toContainEqual([servido, true]);
    const auditoria = await db().auditLog.findMany({ orderBy: { at: 'asc' } });
    expect(auditoria.map((a) => [a.action, a.detail])).toEqual([
      ['provedor.modelo-removido', servido],
      ['provedor.modelo-restaurado', servido],
    ]);
    expect(auditoria[0]).toMatchObject({ before: { modelos: [servido], removidos: [] }, after: { modelos: [], removidos: [servido] } });
  });

  it('remover o desligado só esconde (repetir não grava de novo); acrescentar tira dos removidos e volta a servir', async () => {
    expect(await removerModelo('ds', { modelo: desligado! }, dono)).toEqual({ modelo: desligado, estavaServido: false });
    expect(await removerModelo('ds', { modelo: desligado! }, dono)).toEqual({ modelo: desligado, estavaServido: false });
    expect(await listas()).toEqual({ models: [servido], hiddenModels: [desligado] });
    expect(await db().auditLog.count()).toBe(1);
    // Desfazer de quem não era servido não passa a servir.
    await restaurarModelo('ds', { modelo: desligado!, servir: false }, dono);
    expect(await listas()).toEqual({ models: [servido], hiddenModels: [] });
    await removerModelo('ds', { modelo: desligado! }, dono);
    expect(await acrescentarModelo('ds', { modelo: desligado! }, dono)).toEqual({ modelo: desligado, jaServido: false });
    expect(await listas()).toEqual({ models: [servido, desligado], hiddenModels: [] });
    expect(await cartao()).toContainEqual([desligado, true]);
  });
});
