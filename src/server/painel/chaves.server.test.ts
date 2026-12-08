// Chaves de API pelo painel, contra o Postgres de teste: o valor aparece uma vez e só o hash fica; escopo e revogação
// valem na próxima requisição; rotação mantém o id da chave, e o valor anterior autentica COMO ela só durante a janela.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { esquemaSegurancaDaChave } from '@/engine/esquemas';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { autenticar, esquecerChaves } from '@/server/proxy/chave';
import type { Ator } from './acao';
import { criarChave, detalheDaChave, editarChave, esquemaFormularioDaChave, listarChaves, revogarChave, rotacionarChave, type FormularioDaChave } from './chaves';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ATOR: Ator = { id: 'u1', nome: 'Dono', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '10.0.0.1' };
const HORA = 3_600_000;

async function conta(id: string, providerId: string, alias: string, tags: string[] = []) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: `segredo-${id}` });
  await db().account.create({ data: { id, providerId, alias, label: alias, tags, credentials: Uint8Array.from(dados), dataKeyId } });
}

function formulario(extra: Partial<FormularioDaChave> = {}): FormularioDaChave {
  return esquemaFormularioDaChave.parse({
    nome: 'Notebook',
    responsavel: 'Dono',
    escopo: { providers: { pa: { mode: 'selected', accounts: ['a1'] } } },
    modelos: {},
    limites: {},
    seguranca: { ips: [] },
    expiraEmDias: 90,
    ...extra,
  });
}

const comValor = (valor: string) => new Headers({ authorization: `Bearer ${valor}` });
/** Quem o proxy aceita com este valor: a chave achada e ATIVA (a revogada o planejador recusa com 401). */
async function quemAutentica(valor: string, agora = Date.now()) {
  esquecerChaves();
  const r = await autenticar(comValor(valor), agora);
  return 'chave' in r && r.chave.status === 'active' ? r.chave : null;
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Account", "Provider", "ApiKey", "AuditLog", "Settings" RESTART IDENTITY CASCADE');
  await db().provider.create({ data: { id: 'pa', upstreamId: 'openai-compatible-chat-pa', name: 'Provedor A', kind: 'apikey', models: ['m'] } });
  await db().provider.create({ data: { id: 'pb', upstreamId: 'openai-compatible-chat-pb', name: 'Provedor B', kind: 'oauth', models: ['m'] } });
  await conta('a1', 'pa', 'um', ['time']);
  await conta('a2', 'pa', 'dois');
  await conta('b1', 'pb', 'tres');
  invalidarFoto();
  esquecerChaves();
});

afterAll(async () => {
  await db().$disconnect();
});

describe('criar', () => {
  it('devolve o valor uma vez, guarda só o hash e a chave autentica', async () => {
    const { id, valor } = await criarChave(formulario(), ATOR);
    const linha = await db().apiKey.findUniqueOrThrow({ where: { id } });
    expect(valor).toMatch(/^mr_live_/);
    expect(JSON.stringify(linha)).not.toContain(valor);
    expect(linha.hash).toBe(cofre().hashDaChaveDeApi(valor));
    expect((await quemAutentica(valor))?.id).toBe(id);
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'chave.criada' } });
    expect(JSON.stringify(auditoria)).not.toContain(valor);
    expect(auditoria.detail).toBe('1 conta no alcance');
  });

  it('API nativa do ElevenLabs: desligada por padrão; o nível escolhido vale na chave', async () => {
    const padrao = await criarChave(formulario(), ATOR);
    expect((await quemAutentica(padrao.valor))?.seguranca.elevenlabs).toBe('desligado');
    const geradora = await criarChave(formulario({ nome: 'Gera áudio', seguranca: esquemaSegurancaDaChave.parse({ elevenlabs: 'gerar' }) }), ATOR);
    expect((await quemAutentica(geradora.valor))?.seguranca.elevenlabs).toBe('gerar');
  });

  it('economia de tokens: herda por padrão; a política escolhida vale na chave', async () => {
    const padrao = await criarChave(formulario(), ATOR);
    expect((await quemAutentica(padrao.valor))?.seguranca.compressao).toEqual({ modo: 'herdar', perfil: 'herdar', concisa: 'herdar' });
    const compressao = { modo: 'observar', perfil: 'agressivo', concisa: 'herdar' } as const;
    const propria = await criarChave(formulario({ nome: 'Com política', seguranca: esquemaSegurancaDaChave.parse({ compressao }) }), ATOR);
    expect((await quemAutentica(propria.valor))?.seguranca.compressao).toEqual(compressao);
  });

  it('a saída média separa os pedidos com e sem resposta concisa, e com poucos pedidos não diz nada', async () => {
    const { id } = await criarChave(formulario(), ATOR);
    const log = (n: number, extra: object) =>
      db().requestLog.createMany({
        data: Array.from({ length: n }, (_, i) => ({ id: `${id}-${JSON.stringify(extra).length}-${i}`, keyId: id, endpoint: '/v1/messages', requestedModel: 'opus', stream: false, latencyMs: 1, trace: [], status: 200, ...extra })),
      });
    await log(10, { outputTokens: 400 });
    await log(4, { outputTokens: 100, compression: { modo: 'desligado', concisa: 'leve' } });
    expect((await detalheDaChave(id))?.saidaMedia).toEqual({ concisa: null, normal: 400 });
    await log(6, { outputTokens: 100, compression: { modo: 'desligado', concisa: 'media' } });
    // Uso estimado não entra na média.
    await log(20, { outputTokens: 9_000, usageEstimated: true });
    expect((await detalheDaChave(id))?.saidaMedia).toEqual({ concisa: 100, normal: 400 });
    await db().requestLog.deleteMany({ where: { keyId: id } });
  });

  it('recusa chave sem alcance, conta de outro provedor e IP inválido', async () => {
    await expect(criarChave(formulario({ escopo: { providers: {}, pools: [], clientSelect: false, autoNew: true } }), ATOR)).rejects.toThrow(/não alcança nenhuma conta/);
    await expect(criarChave(formulario({ escopo: { providers: { pa: { mode: 'selected', accounts: ['b1'] } }, pools: [], clientSelect: false, autoNew: true } }), ATOR)).rejects.toThrow(/não existe no provedor pa/);
    expect(() => formulario({ seguranca: esquemaSegurancaDaChave.parse({ ips: ['10.0.0.0/33'] }) })).toThrow(/IP ou rede inválida/);
    expect(await db().apiKey.count()).toBe(0);
  });
});

describe('editar', () => {
  it('o escopo novo vale na próxima requisição, e a validade pode ser mantida', async () => {
    const { id, valor } = await criarChave(formulario(), ATOR);
    await quemAutentica(valor); // põe no cache curto do proxy
    const antes = (await db().apiKey.findUniqueOrThrow({ where: { id } })).expiresAt;
    await editarChave(id, formulario({ escopo: { providers: { pa: { mode: 'all' }, pb: { mode: 'all' } }, pools: [], clientSelect: true, autoNew: true }, expiraEmDias: -1 }), ATOR);
    const r = await autenticar(comValor(valor)); // sem esquecer o cache à mão: a edição já esqueceu
    expect('chave' in r && r.chave.escopo.providers.pb).toEqual({ mode: 'all' });
    expect((await db().apiKey.findUniqueOrThrow({ where: { id } })).expiresAt).toEqual(antes);
    const auditoria = await db().auditLog.findFirstOrThrow({ where: { action: 'chave.editada' } });
    expect(auditoria.detail).toBe('3 contas no alcance');
    expect(auditoria.before).not.toBeNull();
  });
});

describe('rotacionar', () => {
  it('mantém o id; o valor anterior autentica como a chave só durante a janela', async () => {
    const agora = Date.now();
    const { id, valor: antigo } = await criarChave(formulario(), ATOR, agora);
    const { valor: novo, anteriorAte } = await rotacionarChave(id, 24, ATOR, agora);
    expect(anteriorAte?.getTime()).toBe(agora + 24 * HORA);
    expect((await quemAutentica(novo, agora))?.id).toBe(id);
    expect((await quemAutentica(antigo, agora + HORA))?.id).toBe(id);
    // durante a janela, o valor anterior já segue o escopo editado da chave
    await editarChave(id, formulario({ escopo: { providers: { pb: { mode: 'all' } }, pools: [], clientSelect: false, autoNew: true }, expiraEmDias: -1 }), ATOR);
    expect((await quemAutentica(antigo, agora + HORA))?.escopo.providers).toEqual({ pb: { mode: 'all' } });
    expect(await quemAutentica(antigo, agora + 25 * HORA)).toBeNull();

    const lista = await listarChaves(agora);
    expect(lista).toHaveLength(1); // a linha do valor anterior não aparece como chave
    expect(lista[0]?.anteriorValeAte?.getTime()).toBe(agora + 24 * HORA);
  });

  it('janela 0 encerra o valor anterior na hora', async () => {
    const { id, valor: antigo } = await criarChave(formulario(), ATOR);
    await rotacionarChave(id, 0, ATOR);
    expect(await quemAutentica(antigo)).toBeNull();
    expect(await db().apiKey.count()).toBe(1);
  });
});

describe('revogar', () => {
  it('derruba a chave e o valor anterior em janela de troca; chave revogada não muda mais', async () => {
    const { id, valor: antigo } = await criarChave(formulario(), ATOR);
    const { valor: novo } = await rotacionarChave(id, 168, ATOR);
    await revogarChave(id, ATOR);
    expect(await quemAutentica(novo)).toBeNull();
    expect(await quemAutentica(antigo)).toBeNull();
    await expect(editarChave(id, formulario(), ATOR)).rejects.toThrow(/revogada/);
    expect((await db().auditLog.findMany({ orderBy: { at: 'asc' } })).map((a) => a.action)).toEqual(['chave.criada', 'chave.rotacionada', 'chave.revogada']);
  });

  // No build, a ação do painel e o proxy recebem cada um a sua cópia deste módulo (ver `src/server/unico.ts`). Com um
  // cache por cópia, a chave revogada seguia autenticando no proxy pelos 15 s de validade do cache.
  it('a revogação feita pela ação derruba a chave no proxy na hora, mesmo sendo outra cópia do módulo', async () => {
    const { id, valor } = await criarChave(formulario(), ATOR);
    vi.resetModules();
    const doProxy = await import('@/server/proxy/chave');
    expect(doProxy.autenticar).not.toBe(autenticar);
    // O proxy autentica e guarda a chave no cache dele.
    const antes = await doProxy.autenticar(comValor(valor));
    expect('chave' in antes && antes.chave.status).toBe('active');
    // A ação (esta cópia) revoga; o proxy (a outra) não pode mais aceitar.
    await revogarChave(id, ATOR);
    const depois = await doProxy.autenticar(comValor(valor));
    expect('chave' in depois && depois.chave.status === 'active').toBe(false);
  });
});
