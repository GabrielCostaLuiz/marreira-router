// Provedores e contas pelo painel, contra o Postgres de teste: credencial só no cofre (nunca na tela nem na
// auditoria), pausa que vale mesmo com o estado vivo dizendo outra coisa, e remoção que não deixa referência solta
// nem amplia acesso.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerDestinos } from '@/upstream';
import { itemDoCatalogo } from '@/upstream/catalogo';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import type { Ator } from './acao';
import { esquemaEstagioDoCombo } from './combos';
import { esquemaPadroes } from './configuracoes';
import {
  adicionarConta,
  ajustarProvedor,
  conectarConta,
  criarProvedorCompativel,
  detalheDoProvedor,
  editarConta,
  esquemaAjustesDoProvedor,
  esquemaDadosDaConta,
  esquemaNovaConta,
  esquemaProvedorCompativel,
  garantirProvedorDoCatalogo,
  listarProvedores,
  moverConta,
  pausarConta,
  religarConta,
  removerConta,
  trocarCredencial,
  type NovaConta,
} from './provedores';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ATOR: Ator = { id: 'u1', nome: 'Dono', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '10.0.0.1' };

const nova = (extra: Partial<NovaConta> & Pick<NovaConta, 'credencial'>): NovaConta =>
  esquemaNovaConta.parse({ alias: 'trabalho', rotulo: '', etiquetas: [], peso: 100, tetoMensalUsd: null, maxSimultaneas: 0, ...extra });

async function conta(id: string, providerId: string, alias: string) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: `segredo-${id}` });
  await db().account.create({ data: { id, providerId, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId } });
}

async function credencialDe(id: string) {
  const c = await db().account.findUniqueOrThrow({ where: { id } });
  return cofre().decifrarCredencial<Record<string, unknown>>(id, c.credentials, c.dataKeyId);
}

async function statusNaFoto(id: string) {
  invalidarFoto();
  const vivo = estadoVivo().sobrepor((await obterFoto()).foto, Date.now());
  return vivo.contas.find((c) => c.id === id)?.status;
}

const acoes = async () => (await db().auditLog.findMany({ orderBy: { at: 'asc' } })).map((a) => a.action);

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "VirtualModel", "Account", "Provider", "ApiKey", "AuditLog", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().provider.create({ data: { id: 'pa', upstreamId: 'openai-compatible-chat-pa', name: 'Provedor A', kind: 'apikey', models: ['m'] } });
  await conta('a1', 'pa', 'um');
  await conta('a2', 'pa', 'dois');
  for (const id of ['a1', 'a2']) estadoVivo().esquecer(id);
  invalidarFoto();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('conectar', () => {
  it('provedor do catálogo com chave: cria o provedor na primeira conta, a chave vai cifrada e só o final aparece', async () => {
    const r = await conectarConta('openrouter', nova({ credencial: { tipo: 'chave', valor: 'sk-or-v1-abcdefgh1234' }, etiquetas: ['Time', 'time'] }), ATOR);
    expect(r.ref).toBe('openrouter@trabalho');
    const p = await db().provider.findUniqueOrThrow({ where: { id: 'openrouter' } });
    expect(p).toMatchObject({ upstreamId: 'openrouter', kind: 'apikey' });
    // O OpenRouter só repassa: o registro não lista modelo de texto, e o cliente pede openrouter/<modelo> (prefixo explícito passa).
    expect(p.models).toEqual([]);
    const c = await db().account.findUniqueOrThrow({ where: { id: r.contaId } });
    expect(c).toMatchObject({ email: 'chave …1234', label: 'trabalho', tags: ['time'], priority: 1 });
    expect(await credencialDe(r.contaId)).toEqual({ apiKey: 'sk-or-v1-abcdefgh1234' });
    const auditoria = await db().auditLog.findMany();
    expect(auditoria.map((a) => a.action)).toEqual(['provedor.conectado', 'conta.conectada']);
    expect(JSON.stringify(auditoria)).not.toContain('abcdefgh');

    await expect(conectarConta('openrouter', nova({ credencial: { tipo: 'chave', valor: 'sk-or-v1-outra-chave' } }), ATOR)).rejects.toThrow(/Já existe a conta openrouter@trabalho/);
    const segunda = await adicionarConta('openrouter', nova({ alias: 'pessoal', credencial: { tipo: 'chave', valor: 'sk-or-v1-outra-chave' } }), ATOR);
    expect((await db().account.findUniqueOrThrow({ where: { id: segunda.contaId } })).priority).toBe(2);
  });

  it('assinatura nasce com afinidade de sessão (o cache de prompt fica na conta); chave de API, não', async () => {
    const { provedor: assinatura } = await garantirProvedorDoCatalogo(itemDoCatalogo('claude')!, ATOR);
    expect(assinatura).toMatchObject({ kind: 'oauth', sticky: true });
    const { provedor: chave } = await garantirProvedorDoCatalogo(itemDoCatalogo('openrouter')!, ATOR);
    expect(chave).toMatchObject({ kind: 'apikey', sticky: false });
  });

  it('servidor local guarda o endereço na credencial da conta; assinatura sem chave aponta para o login', async () => {
    // Endereço interno só entra liberado pela instância (MR_DESTINOS_INTERNOS): sem isso, recusa sem gravar nada.
    const local = nova({ alias: 'notebook', credencial: { tipo: 'servidor-local', url: 'http://192.168.0.10:11434' } });
    await expect(conectarConta('ollama-local', local, ATOR)).rejects.toThrow(/é interno/);
    expect(await db().provider.findUnique({ where: { id: 'ollama-local' } })).toBeNull();
    const antes = process.env.MR_DESTINOS_INTERNOS;
    process.env.MR_DESTINOS_INTERNOS = `${antes},192.168.0.10:11434`;
    esquecerDestinos();
    const r = await conectarConta('ollama-local', local, ATOR).finally(() => {
      process.env.MR_DESTINOS_INTERNOS = antes;
      esquecerDestinos();
    });
    expect(await credencialDe(r.contaId)).toEqual({ providerSpecificData: { baseUrl: 'http://192.168.0.10:11434' } });
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'ollama-local' } })).kind).toBe('local');
    await conectarConta('deepseek', nova({ alias: 'uso', credencial: { tipo: 'chave', valor: 'sk-deepseek-123456' } }), ATOR);
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'ds' } })).models.length).toBeGreaterThan(0);
    await expect(conectarConta('claude', nova({ credencial: { tipo: 'chave', valor: 'sk-ant-qualquer' } }), ATOR)).rejects.toThrow(/Entrar com a conta/);
    expect(esquemaNovaConta.safeParse({ ...nova({ credencial: { tipo: 'sem-credencial' } }), alias: 'Com Espaço' }).success).toBe(false);
  });

  it('compatível: upstream pelo formato, endereço na config, prefixo não pode ser de outro provedor', async () => {
    const dados = (prefixo: string) =>
      esquemaProvedorCompativel.parse({
        prefixo,
        nome: 'Meu vLLM',
        formato: 'openai-chat',
        baseUrl: 'http://203.0.113.5:8000/v1',
        modelos: ['qwen3-coder', 'qwen3-coder'],
        conta: { alias: 'gpu', rotulo: '', etiquetas: [], peso: 100, tetoMensalUsd: null, maxSimultaneas: 0, credencial: { tipo: 'sem-credencial' } },
      });
    await expect(criarProvedorCompativel(dados('cc'), ATOR)).rejects.toThrow(/prefixo cc\/ já é de Claude Code/);
    await expect(criarProvedorCompativel(dados('pa'), ATOR)).rejects.toThrow(/Provedor A/);
    // Endereço para dentro do servidor (outro container, o painel do proxy): recusado ao gravar.
    await expect(criarProvedorCompativel({ ...dados('interno'), baseUrl: 'http://10.90.20.3:8080/v1' }, ATOR)).rejects.toThrow(/é interno/);
    const r = await criarProvedorCompativel(dados('vllm'), ATOR);
    expect(await db().provider.findUniqueOrThrow({ where: { id: 'vllm' } })).toMatchObject({ upstreamId: 'openai-compatible-chat-vllm', config: { baseUrl: 'http://203.0.113.5:8000/v1' }, models: ['qwen3-coder'] });
    expect(await credencialDe(r.contaId)).toEqual({});
    expect(await acoes()).toEqual(['conta.conectada', 'provedor.criado']);
  });

  it('compatível: se a conta não puder ser criada, o provedor não fica para trás ocupando o prefixo', async () => {
    const dados = esquemaProvedorCompativel.parse({
      prefixo: 'litellm',
      nome: 'LiteLLM',
      formato: 'openai-chat',
      baseUrl: 'http://203.0.113.6:4000/v1',
      modelos: ['gpt-5'],
      conta: { alias: 'empresa', rotulo: '', etiquetas: [], peso: 100, tetoMensalUsd: null, maxSimultaneas: 0, credencial: { tipo: 'chave', valor: 'sk-litellm-teste' } },
    });
    const cifrar = vi.spyOn(cofre(), 'cifrarCredencial').mockRejectedValueOnce(new Error('cofre fora do ar'));
    try {
      await expect(criarProvedorCompativel(dados, ATOR)).rejects.toThrow('cofre fora do ar');
    } finally {
      cifrar.mockRestore();
    }
    expect(await db().provider.findUnique({ where: { id: 'litellm' } })).toBeNull();
    expect(await acoes()).toEqual([]);
    // A segunda tentativa do mesmo formulário passa (antes: "Prefixo em uso").
    const r = await criarProvedorCompativel(dados, ATOR);
    expect(r.ref).toBe('litellm@empresa');
    expect(await db().account.count({ where: { providerId: 'litellm' } })).toBe(1);
  });
});

describe('estado da conta', () => {
  it('pausar vale mesmo com o estado vivo em espera; religar tira da espera e fecha o circuito', async () => {
    estadoVivo().registrarFalha('a1', { status: 'cooldown', cooldownAte: Date.now() + 3_600_000, ultimoErro: '429' }, false);
    expect(await statusNaFoto('a1')).toBe('cooldown');
    await pausarConta('a1', ATOR);
    expect(await statusNaFoto('a1')).toBe('paused');
    await estadoVivo().descarregar();
    expect((await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).status).toBe('paused');

    await religarConta('a1', ATOR);
    expect(await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).toMatchObject({ status: 'ok', circuit: 'closed', cooldownUntil: null, lastError: null });
    expect(await statusNaFoto('a1')).toBe('ok');
    expect(await acoes()).toEqual(['conta.pausada', 'conta.retomada']);
  });

  it('trocar a chave tira do erro e esquece a credencial antiga', async () => {
    await db().account.update({ where: { id: 'a1' }, data: { status: 'error', circuit: 'open', lastError: '401 do provedor' } });
    await trocarCredencial('a1', { tipo: 'chave', valor: 'nova-chave-9876' }, ATOR);
    expect(await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).toMatchObject({ status: 'ok', circuit: 'closed', email: 'chave …9876' });
    expect(await credencialDe('a1')).toEqual({ apiKey: 'nova-chave-9876' });
    await expect(trocarCredencial('a1', { tipo: 'servidor-local', url: 'http://127.0.0.1:1' }, ATOR)).rejects.toThrow(/credencial/i);
  });

  it('mover a prioridade troca de posição com a vizinha; na ponta não faz nada', async () => {
    await moverConta('a2', 'subir', ATOR);
    const ordem = async () => (await db().account.findMany({ where: { providerId: 'pa' }, orderBy: { priority: 'asc' } })).map((a) => a.id);
    expect(await ordem()).toEqual(['a2', 'a1']);
    await moverConta('a2', 'subir', ATOR);
    expect(await ordem()).toEqual(['a2', 'a1']);
  });
});

describe('remover conta', () => {
  it('tira a conta das chaves (sem nunca virar "todas"), dos pools e dos combos; recusa se ela é o único alvo', async () => {
    const escopo = (accounts: string[]) => ({ providers: { pa: { mode: 'selected', accounts } }, pools: [], clientSelect: false });
    const k = (id: string, accounts: string[]) =>
      db().apiKey.create({ data: { id, name: id, prefix: 'mr_live_x', last4: id, hash: `h-${id}`, scope: escopo(accounts), models: {}, limits: {}, security: {} } });
    await k('so-a1', ['a1']);
    await k('a1-a2', ['a1', 'a2']);
    await db().pool.create({ data: { id: 'pl', name: 'Pool', members: { create: [{ accountId: 'a1', position: 0 }, { accountId: 'a2', position: 1 }] } } });
    await db().combo.create({ data: { id: 'cb', stages: { create: [{ position: 0, model: 'm', target: { type: 'accounts', ids: ['a1'] }, advanceOn: ['quota'] }] } } });

    await expect(removerConta('a1', ATOR)).rejects.toThrow(/única conta de: combo cb, estágio 1/);
    expect(await db().account.count({ where: { id: 'a1' } })).toBe(1);

    await db().comboStage.updateMany({ data: { target: { type: 'accounts', ids: ['a1', 'a2'] } } });

    // Pool em que ela é o único membro: ficaria vazio, e o combo, o modelo virtual ou a chave que apontam para ele
    // ficariam sem rota. O modelo virtual aparece pelo NOME que o cliente chama, não pelo modelo canônico.
    await db().pool.create({ data: { id: 'so', name: 'Só ela', members: { create: [{ accountId: 'a1', position: 0 }] } } });
    await db().virtualModel.create({ data: { id: 'mr/rapido', model: 'm', targets: [{ type: 'accounts', ids: ['a1'] }] } });
    await expect(removerConta('a1', ATOR)).rejects.toThrow(/única conta de: pool Só ela; modelo virtual mr\/rapido\./);
    expect(await db().account.count({ where: { id: 'a1' } })).toBe(1);
    await db().poolMember.create({ data: { poolId: 'so', accountId: 'a2', position: 1 } });
    await db().virtualModel.delete({ where: { id: 'mr/rapido' } });

    const r = await removerConta('a1', ATOR);
    expect(r).toMatchObject({ chaves: 2, pools: 2, combos: 1 });
    expect((await db().apiKey.findUniqueOrThrow({ where: { id: 'so-a1' } })).scope).toMatchObject({ providers: {} });
    expect((await db().apiKey.findUniqueOrThrow({ where: { id: 'a1-a2' } })).scope).toMatchObject({ providers: { pa: { mode: 'selected', accounts: ['a2'] } } });
    expect(await db().poolMember.findMany({ orderBy: { poolId: 'asc' } })).toMatchObject([{ poolId: 'pl', accountId: 'a2' }, { poolId: 'so', accountId: 'a2' }]);
    expect((await db().comboStage.findFirstOrThrow()).target).toEqual({ type: 'accounts', ids: ['a2'] });
    expect(await acoes()).toEqual(['conta.removida']);
  });
});

describe('provedor', () => {
  it('o tempo limite que a instância aceita, o provedor e o estágio de combo também aceitam', async () => {
    // O provedor novo nasce com o padrão da instância: com a faixa do provedor menor (600) que a da instância (1800),
    // um padrão de 900 s criava provedor que a tela de ajustes não deixava salvar.
    for (const esquema of [esquemaPadroes.shape.timeoutS, esquemaAjustesDoProvedor.shape.timeoutS, esquemaEstagioDoCombo.shape.timeoutS]) {
      expect([TEMPO_LIMITE_S.min, 900, TEMPO_LIMITE_S.max].map((v) => esquema.safeParse(v).success)).toEqual([true, true, true]);
      expect([TEMPO_LIMITE_S.min - 1, TEMPO_LIMITE_S.max + 1, 90.5].map((v) => esquema.safeParse(v).success)).toEqual([false, false, false]);
    }
    await ajustarProvedor('pa', { estrategia: 'priority', sticky: false, autoRoute: true, timeoutS: 900, retries: 1, modelos: ['m'] }, ATOR);
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'pa' } })).timeoutS).toBe(900);
  });

  it('a economia de tokens do provedor não leva junto o endereço dele, e salvar sem ela a mantém', async () => {
    const ajustes = { estrategia: 'priority', sticky: false, autoRoute: true, timeoutS: 90, retries: 1, modelos: ['m'] } as const;
    await db().provider.update({ where: { id: 'pa' }, data: { config: { baseUrl: 'http://127.0.0.1:9/v1' } } });
    const compressao = { modo: 'aplicar', perfil: 'seguro', concisa: 'media' } as const;
    await ajustarProvedor('pa', esquemaAjustesDoProvedor.parse({ ...ajustes, compressao }), ATOR);
    await ajustarProvedor('pa', esquemaAjustesDoProvedor.parse(ajustes), ATOR);
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'pa' } })).config).toEqual({ baseUrl: 'http://127.0.0.1:9/v1', compressao });
    expect((await detalheDoProvedor('pa'))?.compressao).toEqual(compressao);
    expect(() => esquemaAjustesDoProvedor.parse({ ...ajustes, compressao: { modo: 'turbo' } })).toThrow();
  });

  it('o teto de pedidos simultâneos da conta: nasce sem limite, a edição grava, vai à foto e ao detalhe, e fica na auditoria', async () => {
    expect(esquemaDadosDaConta.shape.maxSimultaneas.safeParse(0).success).toBe(true);
    expect(esquemaDadosDaConta.shape.maxSimultaneas.safeParse(101).success).toBe(false);
    expect(esquemaDadosDaConta.shape.maxSimultaneas.safeParse(-1).success).toBe(false);
    expect(esquemaDadosDaConta.shape.maxSimultaneas.safeParse(1.5).success).toBe(false);
    expect((await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).maxConcurrent).toBe(0);

    await editarConta('a1', { rotulo: 'Um', etiquetas: [], peso: 100, tetoMensalUsd: null, maxSimultaneas: 3 }, ATOR);
    expect((await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).maxConcurrent).toBe(3);
    invalidarFoto();
    expect((await obterFoto()).foto.contas.find((c) => c.id === 'a1')).toMatchObject({ maxSimultaneas: 3, emCurso: 0 });
    expect((await detalheDoProvedor('pa'))!.contas.find((c) => c.id === 'a1')).toMatchObject({ maxSimultaneas: 3 });
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'conta.editada' }, orderBy: { at: 'desc' } });
    expect(JSON.stringify(auditoria.after)).toContain('"maxSimultaneas":3');
    expect(JSON.stringify(auditoria.before)).toContain('"maxSimultaneas":0');

    // Voltar a 0 tira o limite.
    await editarConta('a1', { rotulo: 'Um', etiquetas: [], peso: 100, tetoMensalUsd: null, maxSimultaneas: 0 }, ATOR);
    expect((await db().account.findUniqueOrThrow({ where: { id: 'a1' } })).maxConcurrent).toBe(0);
  });

  it('ajustes valem na foto e listagem/detalhe trazem o estado vivo e o uso de 24 h', async () => {
    await ajustarProvedor('pa', { estrategia: 'round-robin', sticky: true, autoRoute: false, timeoutS: 120, retries: 2, modelos: ['m', 'n'] }, ATOR);
    invalidarFoto();
    expect((await obterFoto()).foto.provedores.find((p) => p.id === 'pa')).toMatchObject({ estrategia: 'round-robin', sticky: true, autoRoute: false, timeoutS: 120, modelos: ['m', 'n'] });

    await db().requestLog.create({ data: { id: 'r1', endpoint: '/v1/chat/completions', requestedModel: 'pa/m', status: 200, servedAccountId: 'a1', stream: false, latencyMs: 300, inputTokens: 10, outputTokens: 5, trace: [] } });
    await db().requestAttempt.create({ data: { requestId: 'r1', position: 0, stageIndex: 0, accountId: 'a1', model: 'm', outcome: 'ok', status: 200, latencyMs: 300 } });
    estadoVivo().registrarFalha('a2', { status: 'error', circuito: 'open', ultimoErro: '401' }, false);

    const lista = await listarProvedores();
    expect(lista[0]!.contas.map((c) => [c.alias, c.status, c.requisicoes, c.tokens])).toEqual([
      ['um', 'ok', 1, 15],
      ['dois', 'error', 0, 0],
    ]);
    const d = await detalheDoProvedor('pa');
    expect(d).toMatchObject({ compativel: true, estrategia: 'round-robin' });
    expect(d!.contas[0]).toMatchObject({ p50: 300, p95: 300 });
    expect(d!.contas[1]).toMatchObject({ ultimoErro: '401', circuito: 'open' });
    expect(d!.modelos.map((m) => [m.id, m.ligado])).toEqual([['m', true], ['n', true]]);
    expect(JSON.stringify(d)).not.toContain('segredo-');
  });
});
