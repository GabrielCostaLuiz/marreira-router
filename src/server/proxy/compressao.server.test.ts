// O compressor de ponta a ponta: rota → política → o que CHEGA ao provedor de mentira → registro no banco de teste.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as chatCompletions } from '@/app/api/v1/chat/completions/route';
import { POST as messages } from '@/app/api/v1/messages/route';
import { esquemaPoliticaDaInstancia, type PoliticaHerdavel } from '@/engine/esquemas';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { esquecerDestinos } from '@/upstream';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { iniciarProvedorFalso, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

let provedor: ProvedorFalso;
let chave = '';
let chaveId = '';

type Politica = Partial<PoliticaHerdavel>;

async function criarConta(id: string, providerId: string, alias: string, apiKey: string) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId, alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId } });
}

async function politicas(p: { instancia?: Politica; chave?: Politica; combo?: Politica; fa?: Politica; fb?: Politica }) {
  const baseUrl = `${provedor.url}/v1`;
  await db().settings.update({ where: { id: 1 }, data: { data: { defaults: { keepAliveS: 15 }, ...(p.instancia ? { compressao: p.instancia } : {}) } } });
  await db().apiKey.update({ where: { id: chaveId }, data: { security: { diagnostico: true, ...(p.chave ? { compressao: p.chave } : {}) } } });
  await db().combo.update({ where: { id: 'combo' }, data: { options: p.combo ? { compressao: p.combo } : {} } });
  for (const id of ['fa', 'fb'] as const) await db().provider.update({ where: { id }, data: { config: { baseUrl, ...(p[id] ? { compressao: p[id] } : {}) } } });
  invalidarFoto();
  esquecerChaves();
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe('TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "ComboStage", "Combo", "Rule", "Account", "Provider", "ApiKey", "Model", "Settings" RESTART IDENTITY CASCADE');
  const baseUrl = `${provedor.url}/v1`;
  await db().settings.create({ data: { id: 1, data: {} } });
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', retries: 0, models: ['modelo-a'], config: { baseUrl } } });
  await db().provider.create({ data: { id: 'fb', upstreamId: 'anthropic-compatible-fb', name: 'Falso B', kind: 'apikey', strategy: 'priority', retries: 0, models: ['modelo-a'], config: { baseUrl } } });
  await criarConta('ca', 'fa', 'a', 'chave-a');
  await criarConta('cb', 'fb', 'b', 'chave-b');
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: ['tools'], priceInPerM: 1, priceOutPerM: 2 } });
  await db().combo.create({
    data: {
      id: 'combo',
      stages: {
        create: [
          { position: 0, model: 'erro-500', target: { type: 'provider', id: 'fa' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 },
          { position: 1, model: 'modelo-a', target: { type: 'provider', id: 'fb' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 },
        ],
      },
    },
  });
  await db().provider.update({ where: { id: 'fa' }, data: { models: ['modelo-a', 'erro-500'] } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  chaveId = (
    await db().apiKey.create({
      data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { fa: { mode: 'all' }, fb: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: { diagnostico: true } },
    })
  ).id;
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  esquecerDestinos();
  zerarLimitador();
  for (const id of ['ca', 'cb']) estadoVivo().esquecer(id);
  provedor.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

const JSON_BONITO = JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ id: i, nome: `item ${i}` })), null, 2);
const JSON_CURTO = JSON.stringify(JSON.parse(JSON_BONITO));

type Mensagem = Record<string, unknown>;
const turnoOpenai = (id: string, saida: string): Mensagem[] => [
  { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: 'listar', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: id, content: saida },
];
const conversa = (...turnos: Mensagem[][]): Mensagem[] => [{ role: 'system', content: 'instrução' }, { role: 'user', content: 'oi' }, ...turnos.flat()];

function pedir(rota: string, corpo: unknown, extra: Record<string, string> = {}) {
  return new Request(`http://127.0.0.1:20140${rota}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}`, 'user-agent': 'teste/1.0', ...extra },
    body: JSON.stringify(corpo),
  });
}

async function chat(model: string, msgs: Mensagem[], extra: Record<string, string> = {}) {
  const r = await chatCompletions(pedir('/v1/chat/completions', { model, messages: msgs, tools: [{ type: 'function', function: { name: 'listar', parameters: { type: 'object', properties: {} } } }] }, extra));
  const texto = await r.text();
  expect(r.status, texto).toBe(200);
  return r;
}

/** O que chegou ao provedor: o texto da primeira saída de ferramenta, em qualquer dos dois formatos. */
function saidaQueChegou(i = provedor.pedidos.length - 1): unknown {
  const msgs = provedor.pedidos[i]!.corpo.messages as Array<{ role: string; content: unknown }>;
  const openai = msgs.find((m) => m.role === 'tool');
  if (openai) return openai.content;
  const bloco = msgs.flatMap((m) => (Array.isArray(m.content) ? (m.content as Array<{ type: string; content: unknown }>) : [])).find((b) => b.type === 'tool_result');
  return typeof bloco?.content === 'string' ? bloco.content : (bloco?.content as Array<{ text: string }> | undefined)?.[0]?.text;
}

async function registro() {
  await descarregarRegistros();
  return db().requestLog.findFirstOrThrow({ orderBy: { at: 'desc' } });
}

describe('modos', () => {
  it('desligado (o padrão): chega como veio e nada é gravado', async () => {
    await chat('fa/modelo-a', conversa(turnoOpenai('c1', JSON_BONITO)));
    expect(saidaQueChegou()).toBe(JSON_BONITO);
    const r = await registro();
    expect(r).toMatchObject({ compression: null, savedTokens: null, savedEquivUsd: null });
    expect(JSON.stringify(r.trace)).not.toContain('compressao');
  });

  it('aplicar: chega comprimido, e a economia medida vai ao registro, ao dia e ao rastro', async () => {
    await politicas({ instancia: { modo: 'aplicar', perfil: 'seguro' } });
    await chat('fa/modelo-a', conversa(turnoOpenai('c1', JSON_BONITO)));
    expect(saidaQueChegou()).toBe(JSON_CURTO);
    const r = await registro();
    const tirados = JSON_BONITO.length - JSON_CURTO.length;
    const c = r.compression as { antes: number; depois: number; tokens: number; etapas: Record<string, unknown>; estimado: boolean };
    expect(c).toMatchObject({ modo: 'aplicar', perfil: 'seguro', origem: { modo: 'instancia' }, etapas: { json: { blocos: 1, caracteres: tirados } }, estimado: false });
    expect(c.antes - c.depois).toBe(tirados);
    // O provedor de mentira relata 12 tokens de entrada.
    expect(r.savedTokens).toBe(Math.round((tirados * 12) / c.depois));
    expect(Number(r.savedEquivUsd)).toBeGreaterThan(0);
    const dia = await db().usageDaily.findFirstOrThrow();
    expect(Number(dia.savedTokens)).toBe(r.savedTokens);
    expect(Number(dia.savedEquivUsd)).toBe(Number(r.savedEquivUsd));
    const passo = (r.trace as Array<{ tipo: string; titulo: string; detalhe: string }>).find((p) => p.tipo === 'compressao');
    expect(passo).toMatchObject({ titulo: 'Compressão aplicada', detalhe: expect.stringMatching(/^Perfil seguro \(política da instância\): .* caracteres .*espaços de JSON em 1 bloco/) });
  });

  it('observar: chega como veio, a economia que haveria é gravada e não conta como economizada', async () => {
    await politicas({ instancia: { modo: 'observar' } });
    await chat('fa/modelo-a', conversa(turnoOpenai('c1', JSON_BONITO)));
    expect(saidaQueChegou()).toBe(JSON_BONITO);
    const r = await registro();
    expect(r).toMatchObject({ savedTokens: null, savedEquivUsd: null, compression: { modo: 'observar' } });
    expect((r.compression as { tokens: number }).tokens).toBeGreaterThan(0);
    expect(Number((await db().usageDaily.findFirstOrThrow()).savedTokens)).toBe(0);
  });

  it('sem uso relatado, a economia é estimada e sai sem preço', async () => {
    await db().provider.update({ where: { id: 'fa' }, data: { models: ['sem-uso'] } });
    await politicas({ instancia: { modo: 'aplicar' } });
    await chat('fa/sem-uso', conversa(turnoOpenai('c1', JSON_BONITO)));
    const r = await registro();
    expect(r.compression).toMatchObject({ estimado: true, usd: null, tokens: Math.round((JSON_BONITO.length - JSON_CURTO.length) / 4) });
  });
});

describe('cadeia', () => {
  const duas = conversa(turnoOpenai('c1', JSON_BONITO));

  it('a chave manda sobre o combo, o provedor e a instância', async () => {
    await politicas({ chave: { modo: 'desligado' }, combo: { modo: 'aplicar' }, fb: { modo: 'aplicar' }, instancia: { modo: 'aplicar' } });
    await chat('combo', duas);
    expect(saidaQueChegou()).toBe(JSON_BONITO);
  });

  it('o combo manda sobre o provedor e a instância', async () => {
    await politicas({ combo: { modo: 'aplicar' }, fb: { modo: 'desligado' } });
    await chat('combo', duas);
    expect(saidaQueChegou()).toBe(JSON_CURTO);
    expect((await registro()).compression).toMatchObject({ origem: { modo: 'combo' } });
  });

  it('o provedor manda sobre a instância: num combo, um estágio vai como veio e o outro comprimido', async () => {
    await politicas({ fa: { modo: 'desligado' }, fb: { modo: 'aplicar' } });
    await chat('combo', duas);
    expect(provedor.pedidos).toHaveLength(2);
    expect(saidaQueChegou(0)).toBe(JSON_BONITO);
    expect(saidaQueChegou(1)).toBe(JSON_CURTO);
    expect((await registro()).compression).toMatchObject({ origem: { modo: 'provedor' } });
  });

  it('o contrário: o primeiro estágio comprimido não vaza para o segundo', async () => {
    await politicas({ fa: { modo: 'aplicar' }, fb: { modo: 'desligado' } });
    await chat('combo', duas);
    expect(saidaQueChegou(0)).toBe(JSON_CURTO);
    expect(saidaQueChegou(1)).toBe(JSON_BONITO);
    // O registro é o da conta que serviu: ali a compressão estava desligada.
    expect((await registro()).compression).toBeNull();
  });

  it('X-MR-Compress: off desliga o pedido; outro valor não liga nada', async () => {
    await politicas({ chave: { modo: 'aplicar' } });
    await chat('fa/modelo-a', duas, { 'x-mr-compress': 'off' });
    expect(saidaQueChegou()).toBe(JSON_BONITO);
    await chat('fa/modelo-a', duas, { 'x-mr-compress': 'on' });
    expect(saidaQueChegou()).toBe(JSON_CURTO);
    await politicas({});
    await chat('fa/modelo-a', duas, { 'x-mr-compress': 'on' });
    expect(saidaQueChegou()).toBe(JSON_BONITO);
  });
});

describe('cache de prompt', () => {
  it('o prefixo que o provedor recebe num turno é igual no seguinte', async () => {
    await politicas({ instancia: { modo: 'aplicar', perfil: 'agressivo' } });
    const turno1 = conversa(turnoOpenai('c1', JSON_BONITO));
    const turno2 = [...turno1, { role: 'assistant', content: 'feito' }, ...turnoOpenai('c2', JSON_BONITO)];
    await chat('fa/modelo-a', turno1);
    await chat('fa/modelo-a', turno2);
    const [a, b] = provedor.pedidos.map((p) => p.corpo.messages as unknown[]);
    expect(JSON.stringify(b!.slice(0, a!.length))).toBe(JSON.stringify(a));
    expect(JSON.stringify(b!.at(-1))).toContain('Identical to the earlier listar result');
  });

  it('formato da Anthropic, com cache_control: a marca e o pareamento continuam no lugar', async () => {
    await politicas({ instancia: { modo: 'aplicar' } });
    const corpo = {
      model: 'fb/modelo-a',
      max_tokens: 100,
      system: [{ type: 'text', text: 'instrução', cache_control: { type: 'ephemeral' } }],
      messages: [
        { role: 'user', content: 'oi' },
        { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'listar', input: {} }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: JSON_BONITO, cache_control: { type: 'ephemeral' } }] },
      ],
    };
    const r = await messages(pedir('/v1/messages', corpo));
    expect(r.status).toBe(200);
    await r.text();
    const chegou = provedor.pedidos.at(-1)!.corpo.messages as Array<{ content: Array<Record<string, unknown>> }>;
    expect(chegou[2]!.content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 't1', cache_control: { type: 'ephemeral' } });
    expect(saidaQueChegou()).toBe(JSON_CURTO);
  });
});

describe('resposta concisa', () => {
  const system = (i = provedor.pedidos.length - 1) => {
    const corpo = provedor.pedidos[i]!.corpo as { system?: unknown; messages: Array<{ role: string; content: unknown }> };
    return JSON.stringify(corpo.system ?? corpo.messages.filter((m) => m.role === 'system'));
  };

  it('desligada por padrão; ligada, a instrução do nível vai ao system, e o rastro e o registro dizem', async () => {
    await chat('fa/modelo-a', conversa());
    expect(system()).toContain('instrução');
    const semInstrucao = system().length;
    await politicas({ chave: { concisa: 'leve' } });
    await chat('fa/modelo-a', conversa());
    expect(system()).toContain('Respond tersely');
    expect(system().length).toBeGreaterThan(semInstrucao + 500);
    const r = await registro();
    expect(r.compression).toMatchObject({ modo: 'desligado', concisa: 'leve', origem: { concisa: 'chave' }, tokens: null });
    expect(r.savedTokens).toBeNull();
    expect(r.trace).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'compressao', titulo: 'Resposta concisa', detalhe: 'Nível leve (política da chave): a instrução foi acrescentada ao system.' })]));
    await politicas({ chave: { concisa: 'forte' } });
    await chat('fa/modelo-a', conversa());
    expect(system()).toContain('Respond ultra-terse');
  });

  it('o que foi injetado para a primeira conta não vaza para a segunda', async () => {
    await politicas({ fa: { concisa: 'media' } });
    await chat('combo', conversa());
    expect(system(0)).toContain('terse caveman');
    expect(system(1)).not.toContain('terse caveman');
  });

  it('X-MR-Compress: off desliga; o cabeçalho do 9router não', async () => {
    await politicas({ instancia: { concisa: 'leve' } });
    await chat('fa/modelo-a', conversa(), { 'x-mr-compress': 'off' });
    expect(system()).not.toContain('Respond tersely');
    await chat('fa/modelo-a', conversa(), { 'x-9router-token-saver': 'off' });
    expect(system()).toContain('Respond tersely');
    expect(provedor.pedidos.at(-1)!.cabecalhos['x-9router-token-saver']).toBeUndefined();
  });
});

describe('sem opção decorativa', () => {
  it('todo campo da política é lido no proxy', () => {
    const fontes = readFileSync(join(__dirname, 'executor.ts'), 'utf8');
    for (const campo of Object.keys(esquemaPoliticaDaInstancia.shape)) expect(fontes, campo).toMatch(new RegExp(`politica\\.${campo}\\b`));
  });
});
