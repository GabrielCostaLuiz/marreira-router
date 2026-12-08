// O proxy /v1 de ponta a ponta: rota → chave → plano → motor do 9router → provedor de mentira → registro no banco
// de teste. Sem conta real. Cobre os critérios de aceite da fase 1 que dependem do caminho inteiro.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as chatCompletions } from '@/app/api/v1/chat/completions/route';
import { POST as contarTokensRota } from '@/app/api/v1/messages/count_tokens/route';
import { POST as messages } from '@/app/api/v1/messages/route';
import { POST as responses } from '@/app/api/v1/responses/route';
import { GET as models } from '@/app/api/v1/models/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { pedidosEmCurso, zerarOcupacao } from '@/server/ocupacao';
import { esquecerDestinos } from '@/upstream';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { iniciarProvedorFalso, MODELO_SERVIDO, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

let provedor: ProvedorFalso;
let chave = '';

async function criarConta(id: string, providerId: string, alias: string, prioridade: number, credencial: Record<string, unknown>) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, credencial);
  await db().account.create({ data: { id, providerId, alias, label: alias, priority: prioridade, credentials: Uint8Array.from(dados), dataKeyId } });
}

async function semear() {
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings" RESTART IDENTITY CASCADE',
  );
  const baseUrl = `${provedor.url}/v1`;
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  // fa: cobrada por uso (compatível com OpenAI); fb: "assinatura" (compatível com Anthropic, custo zero); fc: credencial morta.
  await db().provider.create({ data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', models: ['modelo-a', 'erro-500', 'sem-uso', 'oscila-1', 'oscila-2', 'mudo-5000'], config: { baseUrl } } });
  await db().provider.create({ data: { id: 'fb', upstreamId: 'anthropic-compatible-fb', name: 'Falso B', kind: 'oauth', strategy: 'priority', models: ['modelo-a'], config: { baseUrl } } });
  await db().provider.create({ data: { id: 'fc', upstreamId: 'openai-compatible-chat-fc', name: 'Falso C', kind: 'apikey', strategy: 'priority', autoRoute: false, models: ['modelo-a'], config: { baseUrl } } });
  await criarConta('conta-fa-ruim', 'fa', 'ruim', 1, { apiKey: 'chave-erro-429' });
  await criarConta('conta-fa-boa', 'fa', 'boa', 2, { apiKey: 'chave-boa-a' });
  await criarConta('conta-fb', 'fb', 'assinatura', 1, { apiKey: 'chave-boa-b' });
  await criarConta('conta-fc', 'fc', 'morta', 1, { apiKey: 'chave-erro-401' });
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: ['tools'], priceInPerM: 1, priceOutPerM: 2 } });
  // Prazo de 1 s numa conta muda, depois a assinatura: o prazo vencido tem de CANCELAR o pedido à primeira.
  await db().combo.create({
    data: {
      id: 'combo-prazo',
      stages: {
        create: [
          { position: 0, model: 'mudo-5000', target: { type: 'accounts', ids: ['conta-fa-boa'] }, strategy: 'priority', advanceOn: ['timeout'], timeoutS: 1, tries: 1 },
          { position: 1, model: 'modelo-a', target: { type: 'provider', id: 'fb' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 },
        ],
      },
    },
  });
  await db().combo.create({
    data: {
      id: 'combo-x',
      stages: {
        create: [
          { position: 0, model: 'erro-500', target: { type: 'provider', id: 'fa' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 },
          { position: 1, model: 'modelo-a', target: { type: 'provider', id: 'fb' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 30, tries: 1 },
        ],
      },
    },
  });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: {
      name: 'teste',
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      scope: { providers: { fa: { mode: 'all' }, fb: { mode: 'all' }, fc: { mode: 'all' } }, clientSelect: true },
      models: { mode: 'all' },
      limits: {},
      security: { diagnostico: true },
    },
  });
}

beforeAll(async () => {
  // As chaves de dados de outro arquivo de teste foram embrulhadas com outra chave-mestra: começa do zero, uma vez (o
  // cofre do processo guarda a chave ativa em memória; apagá-la a cada teste deixaria a conta sem chave no banco).
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  // O registro e o estado gravam em lote: o que sobrou do teste anterior vai ao banco ANTES da limpeza, não depois.
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await semear();
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  zerarOcupacao();
  for (const id of ['conta-fa-ruim', 'conta-fa-boa', 'conta-fb', 'conta-fc']) estadoVivo().esquecer(id);
  provedor.pedidos.length = 0;
  provedor.cancelados.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

function pedir(rota: string, corpo: unknown, extra: Record<string, string> = {}) {
  return new Request(`http://127.0.0.1:20140${rota}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}`, 'user-agent': 'teste/1.0', ...extra },
    body: JSON.stringify(corpo),
  });
}

const mensagens = [{ role: 'user', content: 'Diga olá' }];

describe('chave', () => {
  it('sem chave → 401 no formato da Anthropic em /v1/messages', async () => {
    const r = await messages(new Request('http://x/v1/messages', { method: 'POST', body: '{}' }));
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ type: 'error', error: { type: 'authentication_error' } });
  });

  it('corpo acima do teto → 413 antes de ler, no formato de cada cliente, e nada vai ao provedor', async () => {
    const grande = { 'content-length': String(65 * 1024 * 1024) };
    const openai = await chatCompletions(pedir('/v1/chat/completions', { model: 'modelo-a', messages: mensagens }, grande));
    expect(openai.status).toBe(413);
    expect(await openai.json()).toMatchObject({ error: { code: 'corpo_grande', message: expect.stringContaining('64 MB') } });
    const anthropic = await messages(pedir('/v1/messages', { model: 'modelo-a', messages: mensagens, max_tokens: 10 }, grande));
    expect(anthropic.status).toBe(413);
    expect(await anthropic.json()).toMatchObject({ type: 'error', error: { type: 'request_too_large' } });
    expect(provedor.pedidos).toHaveLength(0);
    // Corpo que não é objeto JSON continua 400 (o teto não mudou a leitura normal).
    const ruim = await chatCompletions(new Request('http://127.0.0.1:20140/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${chave}` }, body: '[1,2]' }));
    expect(ruim.status).toBe(400);
    expect(await ruim.json()).toMatchObject({ error: { code: 'corpo_invalido' } });
  });

  it('chave inexistente → 401 no formato da OpenAI', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'modelo-a', messages: mensagens }, { authorization: 'Bearer mr_live_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }));
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ error: { type: 'authentication_error' } });
  });

  it('grava o último uso e o IP do cliente na chave (atrás de proxy confiável)', async () => {
    process.env.MR_PROXIES_CONFIAVEIS = '1';
    try {
      const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fb/modelo-a', messages: mensagens }, { 'x-forwarded-for': '203.0.113.7' }));
      expect(r.status).toBe(200);
      await r.text();
      await descarregarRegistros();
      const linha = await db().apiKey.findFirstOrThrow({ where: { name: 'teste' } });
      expect(linha.lastIp).toBe('203.0.113.7');
      expect(linha.lastUsedAt).not.toBeNull();
    } finally {
      delete process.env.MR_PROXIES_CONFIAVEIS;
    }
  });
});

describe('chat/completions', () => {
  it('sem o campo stream responde JSON; 429 na primeira conta passa para a segunda antes de qualquer byte', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a', messages: mensagens }));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('application/json');
    expect(r.headers.get('x-mr-served')).toBe('fa@boa modelo-a');
    expect(r.headers.get('x-mr-attempts')).toBe('2');
    const corpo = await r.json();
    expect(corpo.object).toBe('chat.completion');
    expect(corpo.model).toBe(MODELO_SERVIDO); // o model da resposta é o que o provedor serviu, sem maquiagem
    expect(provedor.pedidos.every((p) => !String(p.cabecalhos.authorization).includes('mr_live_'))).toBe(true);

    // A conta do 429 ficou em espera: a próxima requisição nem tenta nela.
    const segunda = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a', messages: mensagens }));
    expect(segunda.headers.get('x-mr-attempts')).toBe('1');

    await descarregarRegistros();
    const registros = await db().requestLog.findMany({ include: { attempts: { orderBy: { position: 'asc' } } }, orderBy: { at: 'asc' } });
    expect(registros).toHaveLength(2);
    const [primeiro] = registros;
    expect(primeiro).toMatchObject({ status: 200, servedAccountId: 'conta-fa-boa', servedModel: 'modelo-a', stream: false, inputTokens: 12, outputTokens: 3, cachedTokens: 4 });
    expect(primeiro?.attempts.map((t) => [t.accountId, t.outcome, t.status])).toEqual([
      ['conta-fa-ruim', 'failed', 429],
      ['conta-fa-boa', 'ok', 200],
    ]);
    expect(Number(primeiro?.costUsd)).toBeGreaterThan(0);
    const diario = await db().usageDaily.findMany();
    expect(diario).toHaveLength(1);
    expect(diario[0]).toMatchObject({ accountId: 'conta-fa-boa', model: 'modelo-a', requests: 2 });

    await estadoVivo().descarregar();
    // O 429 põe em espera SÓ o modelo pedido: a conta segue servindo os outros (o `modelLock_` do 9router).
    const ruim = await db().account.findUniqueOrThrow({ where: { id: 'conta-fa-ruim' } });
    expect(ruim.status).toBe('ok');
    expect(ruim.cooldownUntil).toBeNull();
    const esperas = ruim.modelCooldowns as Record<string, { ate: number; erro: string }>;
    expect(Object.keys(esperas)).toEqual(['modelo-a']);
    expect(esperas['modelo-a']!.ate).toBeGreaterThan(Date.now());
    expect(esperas['modelo-a']!.erro).toContain('429');
  });

  it('5xx passageiro: repete na MESMA conta (novas tentativas do provedor) e serve sem trocar de conta', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/oscila-1@boa', messages: mensagens }, { 'x-mr-explain': '1' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('fa@boa oscila-1');
    expect(r.headers.get('x-mr-attempts')).toBe('2');
    expect(decodeURIComponent(r.headers.get('x-mr-trace') ?? '')).toContain('Nova tentativa em fa@boa');
    expect(provedor.pedidos.filter((p) => p.corpo.model === 'oscila-1')).toHaveLength(2);
  });

  it('com novas tentativas = 0, o 5xx passa direto para a próxima conta', async () => {
    await db().provider.update({ where: { id: 'fa' }, data: { retries: 0 } });
    // A conta 'ruim' passa a responder (credencial boa): o 500 do 'oscila' cai nela primeiro, e sem repetição vai para a 'boa'.
    const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-fa-ruim', { apiKey: 'chave-boa-ruim' });
    await db().account.update({ where: { id: 'conta-fa-ruim' }, data: { credentials: Uint8Array.from(dados), dataKeyId } });
    invalidarFoto();
    esquecerCredencial();
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/oscila-2', messages: mensagens }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('fa@boa oscila-2');
    expect(r.headers.get('x-mr-attempts')).toBe('2');
  });

  describe('conta sem saldo no provedor (a Anthropic responde 400, não 402)', () => {
    async function trocarCredencial(id: string, apiKey: string) {
      const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
      await db().account.update({ where: { id }, data: { credentials: Uint8Array.from(dados), dataKeyId } });
      invalidarFoto();
      esquecerCredencial();
    }

    it('é falha da CONTA: serve pela próxima e põe a conta inteira em espera, com o motivo', async () => {
      await trocarCredencial('conta-fa-ruim', 'chave-sem-saldo');
      const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a', messages: mensagens }));
      expect(r.status).toBe(200);
      expect(r.headers.get('x-mr-served')).toBe('fa@boa modelo-a');
      expect(r.headers.get('x-mr-attempts')).toBe('2');

      await descarregarRegistros();
      await estadoVivo().descarregar();
      const registro = await db().requestLog.findFirstOrThrow({ include: { attempts: { orderBy: { position: 'asc' } } } });
      expect(registro.attempts.map((t) => [t.accountId, t.outcome, t.status])).toEqual([
        ['conta-fa-ruim', 'failed', 400],
        ['conta-fa-boa', 'ok', 200],
      ]);
      const ruim = await db().account.findUniqueOrThrow({ where: { id: 'conta-fa-ruim' } });
      // O crédito é da conta, não de um modelo: a conta toda espera (pouco: 5 min), e a espera diz o que fazer.
      expect(ruim.status).toBe('cooldown');
      expect(ruim.cooldownUntil!.getTime()).toBeGreaterThan(Date.now());
      expect(ruim.cooldownUntil!.getTime()).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
      expect(Object.keys(ruim.modelCooldowns as object)).toEqual([]);
      expect(ruim.lastError).toContain('credit balance is too low');
      expect(ruim.lastError).toContain('conta sem saldo no provedor');

      // A próxima requisição nem tenta nela.
      const segunda = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a', messages: mensagens }));
      expect(segunda.headers.get('x-mr-attempts')).toBe('1');
    });

    it('sem outra conta que sirva, o cliente recebe 402 com a mensagem do provedor (429 faria repetir à toa)', async () => {
      await trocarCredencial('conta-fa-ruim', 'chave-sem-saldo');
      const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a@ruim', messages: mensagens }));
      expect(r.status).toBe(402);
      expect(r.headers.get('retry-after')).toBeNull();
      expect(await r.json()).toMatchObject({ error: { code: 'upstream_quota', message: expect.stringContaining('credit balance is too low') } });
    });
  });

  it('com stream: SSE com [DONE] e o uso registrado no fim do stream', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a@boa', messages: mensagens, stream: true }));
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const texto = await r.text();
    expect(texto).toContain('[DONE]');
    await new Promise((resolver) => setTimeout(resolver, 20));
    await descarregarRegistros();
    expect(await db().requestLog.findFirst()).toMatchObject({ status: 200, stream: true, inputTokens: 12, outputTokens: 3 });
  });

  it('provedor sem uso relatado: registra "não relatado" (null), nunca zero', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/sem-uso@boa', messages: mensagens }));
    expect(r.status).toBe(200);
    await r.arrayBuffer();
    await descarregarRegistros();
    expect(await db().requestLog.findFirst()).toMatchObject({ inputTokens: null, outputTokens: null, costUsd: null });
  });
});

describe('cancelamento: ninguém paga por resposta que ninguém lê', () => {
  const ate = async (condicao: () => boolean, ms = 3_000) => {
    for (const fim = Date.now() + ms; !condicao() && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 25));
  };

  it('prazo do estágio vencido: CANCELA o pedido à conta muda e serve pela seguinte', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'combo-prazo', stream: true, messages: mensagens }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-served')).toBe('fb@assinatura modelo-a');
    await r.text();
    await ate(() => provedor.cancelados.includes('mudo-5000'));
    expect(provedor.cancelados).toContain('mudo-5000');
  });

  it('o cliente fechou a conexão: cancela o provedor, não chama outra conta e não culpa a conta', async () => {
    const cliente = new AbortController();
    const pedido = new Request(pedir('/v1/chat/completions', { model: 'fa/mudo-5000@boa', messages: mensagens }), { signal: cliente.signal });
    const resposta = chatCompletions(pedido);
    await ate(() => provedor.pedidos.length > 0);
    cliente.abort();
    const r = await resposta;
    expect(r.status).toBe(499);
    await ate(() => provedor.cancelados.includes('mudo-5000'));
    expect(provedor.cancelados).toEqual(['mudo-5000']);
    expect(provedor.pedidos).toHaveLength(1); // nenhuma outra conta foi chamada
    expect(estadoVivo().falhasSeguidas('conta-fa-boa')).toBe(0);
    await descarregarRegistros();
    expect(await db().requestLog.findFirst()).toMatchObject({ status: 499, blockReason: 'cliente_desistiu', servedAccountId: null });
  });
});

describe('teto de pedidos simultâneos da conta', () => {
  const ate = async (condicao: () => boolean, ms = 3_000) => {
    for (const fim = Date.now() + ms; !condicao() && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 25));
  };
  async function limitar(id: string, maximo: number) {
    await db().account.update({ where: { id }, data: { maxConcurrent: maximo } });
    invalidarFoto();
  }
  const chat = (modelo: string, extra: Record<string, unknown> = {}) => chatCompletions(pedir('/v1/chat/completions', { model: modelo, messages: mensagens, ...extra }));

  it('conta no teto: o pedido seguinte vai para outra conta da rota, e a vaga volta ao fim da resposta', async () => {
    await criarConta('conta-fa-boa2', 'fa', 'boa2', 3, { apiKey: 'chave-boa-a' });
    await limitar('conta-fa-boa', 1);
    const primeiro = chat('fa/lento-600@{boa,boa2}');
    await ate(() => provedor.pedidos.length === 1);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(1);

    const segundo = await chat('fa/lento-600@{boa,boa2}');
    expect(segundo.status).toBe(200);
    expect(segundo.headers.get('x-mr-served')).toBe('fa@boa2 lento-600');
    const r1 = await primeiro;
    expect(r1.headers.get('x-mr-served')).toBe('fa@boa lento-600');
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
    expect(pedidosEmCurso('conta-fa-boa2')).toBe(0);
  });

  it('sem outra conta na rota: 429 conta_ocupada com Retry-After, nada vai ao provedor e a conta não leva culpa; vaga livre, passa', async () => {
    await limitar('conta-fa-boa', 1);
    const primeiro = chat('fa/lento-600@boa');
    await ate(() => provedor.pedidos.length === 1);

    const barrado = await chat('fa/modelo-a@boa');
    expect(barrado.status).toBe(429);
    expect(barrado.headers.get('retry-after')).toBe('2');
    expect(await barrado.json()).toMatchObject({ error: { code: 'conta_ocupada', message: expect.stringContaining('teto de pedidos simultâneos') } });
    expect(provedor.pedidos).toHaveLength(1);
    expect(estadoVivo().falhasSeguidas('conta-fa-boa')).toBe(0);

    expect((await primeiro).status).toBe(200);
    expect((await chat('fa/modelo-a@boa')).status).toBe(200);
  });

  it('dois pedidos ao mesmo tempo numa conta com teto 1: um serve e o outro recebe 429 (venha o corte do planejador ou do executor)', async () => {
    await limitar('conta-fa-boa', 1);
    const [a, b] = await Promise.all([chat('fa/lento-400@boa'), chat('fa/lento-400@boa')]);
    expect([a.status, b.status].sort()).toEqual([200, 429]);
    const barrado = a.status === 429 ? a : b;
    expect(await barrado.json()).toMatchObject({ error: { code: 'conta_ocupada' } });
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
  });

  it('com stream a vaga fica presa até o último byte e solta no fim', async () => {
    await limitar('conta-fa-boa', 1);
    const r = await chat('fa/lento-400@boa', { stream: true });
    expect(r.status).toBe(200);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(1); // a resposta já voltou ao cliente, o corpo ainda não terminou
    expect((await chat('fa/modelo-a@boa')).status).toBe(429);
    await r.text();
    await ate(() => pedidosEmCurso('conta-fa-boa') === 0);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
  });

  it('o cliente que cancela o stream também devolve a vaga', async () => {
    await limitar('conta-fa-boa', 1);
    const r = await chat('fa/lento-2000@boa', { stream: true });
    const leitor = r.body!.getReader();
    await leitor.read();
    expect(pedidosEmCurso('conta-fa-boa')).toBe(1);
    await leitor.cancel();
    await ate(() => pedidosEmCurso('conta-fa-boa') === 0);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
  });

  it('falha do provedor devolve a vaga: conta que errou não fica presa', async () => {
    await limitar('conta-fa-boa', 1);
    const r = await chat('fa/erro-500@boa');
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
  });

  it('sem teto (o padrão, 0) a conta atende vários ao mesmo tempo', async () => {
    const respostas = await Promise.all([chat('fa/lento-300@boa'), chat('fa/lento-300@boa'), chat('fa/lento-300@boa')]);
    expect(respostas.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(pedidosEmCurso('conta-fa-boa')).toBe(0);
  });
});

describe('destino interno (SSRF)', () => {
  it('endereço gravado que aponta para dentro do servidor: a conta não é chamada, e o motivo vai ao rastro', async () => {
    const antes = process.env.MR_DESTINOS_INTERNOS;
    process.env.MR_DESTINOS_INTERNOS = '';
    esquecerDestinos();
    try {
      const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a@boa', messages: mensagens }));
      expect(r.status).toBe(502);
      expect(JSON.stringify(await r.json())).toContain('é interno');
      expect(provedor.pedidos).toHaveLength(0);
    } finally {
      process.env.MR_DESTINOS_INTERNOS = antes;
      esquecerDestinos();
    }
  });
});

describe('JSON schema de saída (critério 5): só serve quem garante', () => {
  const formato = { type: 'json_schema', json_schema: { name: 'pessoa', schema: { type: 'object', properties: { nome: { type: 'string', minLength: 1 } }, required: ['nome'] } } };

  it('provedor da família Claude: vai como output_config.format e a resposta diz X-MR-Schema: nativo', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fb/modelo-a', messages: mensagens, response_format: formato }));
    expect(r.status).toBe(200);
    await r.json();
    expect(r.headers.get('x-mr-schema')).toBe('nativo');
    const enviado = provedor.pedidos.at(-1)?.corpo as { output_config?: { format?: { schema?: Record<string, unknown> } } };
    expect(enviado.output_config?.format?.schema).toMatchObject({ additionalProperties: false, required: ['nome'] });
  });

  it('conta que não garante, pedida pelo nome: 400 que diz por quê, sem chamar o provedor', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fa/modelo-a', messages: mensagens, response_format: formato }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.message).toContain('nenhuma conta desta rota o garante');
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('roteamento automático: pula quem não garante (motivo no plano) e serve por quem garante', async () => {
    const corpo = { model: 'modelo-a', messages: mensagens, response_format: formato };
    const ensaio = await chatCompletions(pedir('/v1/chat/completions', corpo, { 'x-mr-dry-run': '1' }));
    const { plan } = (await ensaio.json()) as { plan: { estagios: Array<{ excluidas: Array<{ ref: string; motivo: string }> }> } };
    expect(plan.estagios[0]?.excluidas).toContainEqual({ ref: 'fa@boa', motivo: 'Falso A não garante o JSON schema pedido' });
    const r = await chatCompletions(pedir('/v1/chat/completions', corpo));
    expect(r.status).toBe(200);
    await r.json();
    expect(r.headers.get('x-mr-served')).toBe('fb@assinatura modelo-a');
    expect(r.headers.get('x-mr-schema')).toBe('nativo');
  });

  it('pedido sem schema não ganha o cabeçalho', async () => {
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'fb/modelo-a', messages: mensagens }));
    await r.json();
    expect(r.headers.get('x-mr-schema')).toBeNull();
  });
});

describe('messages (Claude Code)', () => {
  it('sem stream devolve um Message da Anthropic, servido pela "assinatura" (custo zero)', async () => {
    const r = await messages(pedir('/v1/messages', { model: 'fb/modelo-a', max_tokens: 100, messages: mensagens }, { 'anthropic-version': '2023-06-01' }));
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(corpo.type).toBe('message');
    expect(corpo.content[0].text).toBe('Olá mundo');
    await descarregarRegistros();
    const registro = await db().requestLog.findFirstOrThrow();
    expect(Number(registro.costUsd)).toBe(0);
    expect(Number(registro.equivUsd)).toBeGreaterThan(0);
  });

  it('credencial do PROVEDOR recusada (401) não volta como 401 ao cliente, e a conta pede login', async () => {
    const r = await messages(pedir('/v1/messages', { model: 'fc/modelo-a', max_tokens: 100, messages: mensagens }));
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ type: 'error', error: { type: 'overloaded_error' } });
    await estadoVivo().descarregar();
    expect(await db().account.findUniqueOrThrow({ where: { id: 'conta-fc' } })).toMatchObject({ status: 'error', circuit: 'open' });
  });

  it('combo: o estágio 1 dá 5xx e o estágio 2 serve; a rota diz qual estágio', async () => {
    const r = await messages(pedir('/v1/messages', { model: 'combo-x', max_tokens: 100, messages: mensagens }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-mr-route')).toBe('combo-x#2');
    expect(r.headers.get('x-mr-served')).toBe('fb@assinatura modelo-a');
  });

  it('dry-run devolve o plano sem chamar provedor', async () => {
    const r = await messages(pedir('/v1/messages', { model: 'combo-x', messages: mensagens }, { 'x-mr-dry-run': '1' }));
    const corpo = await r.json();
    expect(corpo.object).toBe('mr.dry_run');
    expect(corpo.plan.estagios.map((e: { candidatas: Array<{ ref: string }> }) => e.candidatas.map((c) => c.ref))).toEqual([['fa@ruim', 'fa@boa'], ['fb@assinatura']]);
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('segurança ou limites ilegíveis no banco fecham a chave: o padrão vazio seria qualquer IP e sem teto', async () => {
    const { id, security, limits } = await db().apiKey.findFirstOrThrow({ where: { hash: cofre().hashDaChaveDeApi(chave) } });
    for (const data of [{ security: { ips: 'nao-e-lista' }, limits: limits as object }, { security: security as object, limits: { rpm: 'x' } }]) {
      await db().apiKey.update({ where: { id }, data });
      esquecerChaves();
      const r = await messages(pedir('/v1/messages', { model: 'fb/modelo-a', max_tokens: 50, messages: mensagens }));
      expect(r.status).toBe(401);
    }
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('imagem em base64 não conta como texto: um print grande cabe no contexto do modelo', async () => {
    // O modelo precisa ser um que o motor sabe que lê imagem: num nome desconhecido, a conta sai da rota.
    await db().model.create({ data: { id: 'claude-opus-5-5', name: 'Opus', family: 'claude', contextTokens: 100_000, capabilities: ['tools', 'vision'], priceInPerM: 1, priceOutPerM: 2 } });
    await db().provider.update({ where: { id: 'fb' }, data: { models: ['modelo-a', 'claude-opus-5-5'] } });
    invalidarFoto();
    const imagem = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo'.repeat(60_000) } };
    const r = await messages(pedir('/v1/messages', { model: 'fb/claude-opus-5-5', max_tokens: 50, messages: [{ role: 'user', content: [{ type: 'text', text: 'olha' }, imagem] }] }, { 'x-mr-dry-run': '1' }));
    const { plan } = await r.json();
    expect(plan.estagios[0].candidatas.map((c: { ref: string }) => c.ref)).toEqual(['fb@assinatura']);
    // Texto do mesmo tamanho, sim, não cabe (o modelo tem 100 mil tokens).
    const texto = await messages(pedir('/v1/messages', { model: 'fb/claude-opus-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'palavra '.repeat(82_500) }] }, { 'x-mr-dry-run': '1' }));
    const semLugar = (await texto.json()).plan;
    expect(semLugar.estagios.flatMap((e: { candidatas: unknown[] }) => e.candidatas)).toEqual([]);
  });

  it('X-MR-Explain devolve o rastro no cabeçalho', async () => {
    const r = await messages(pedir('/v1/messages', { model: 'fb/modelo-a', max_tokens: 50, messages: mensagens }, { 'x-mr-explain': '1' }));
    await r.arrayBuffer();
    const rastro = JSON.parse(decodeURIComponent(r.headers.get('x-mr-trace') ?? '[]')) as string[][];
    expect(rastro.at(-1)?.[1]).toBe('Servido por fb@assinatura');
    expect(r.headers.get('server-timing')).toMatch(/^auth;dur=[\d.]+, body;dur=.*, plan;dur=.*, upstream;dur=[\d.]+, total;dur=[\d.]+$/);
  });

  it('sem o diagnóstico na chave: dry-run é recusado (nunca ignorado: iria ao provedor) e o rastro não sai', async () => {
    const outra = gerarChaveDeApi();
    await db().apiKey.create({
      data: { name: 'app de fora', prefix: outra.prefixo, last4: outra.ultimos4, hash: cofre().hashDaChaveDeApi(outra.valor), scope: { providers: { fb: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: {} },
    });
    const comOutra = { authorization: `Bearer ${outra.valor}` };
    const ensaio = await messages(pedir('/v1/messages', { model: 'fb/modelo-a', messages: mensagens }, { ...comOutra, 'x-mr-dry-run': '1' }));
    expect(ensaio.status).toBe(403);
    expect(await ensaio.json()).toMatchObject({ error: { message: expect.stringContaining('diagnóstico') } });
    expect(provedor.pedidos).toHaveLength(0);
    const servida = await messages(pedir('/v1/messages', { model: 'fb/modelo-a', max_tokens: 50, messages: mensagens }, { ...comOutra, 'x-mr-explain': '1' }));
    await servida.arrayBuffer();
    expect(servida.status).toBe(200);
    expect(servida.headers.get('x-mr-trace')).toBeNull();
    expect(servida.headers.get('server-timing')).toBeNull();
  });

  it('dry-run nunca mostra conta fora do escopo da chave (o Simulador do painel mostra)', async () => {
    const restrita = gerarChaveDeApi();
    await db().apiKey.create({
      data: { name: 'só fb', prefix: restrita.prefixo, last4: restrita.ultimos4, hash: cofre().hashDaChaveDeApi(restrita.valor), scope: { providers: { fb: { mode: 'all' } } }, models: { mode: 'all' }, limits: {}, security: { diagnostico: true } },
    });
    const r = await messages(pedir('/v1/messages', { model: 'modelo-a', messages: mensagens }, { authorization: `Bearer ${restrita.valor}`, 'x-mr-dry-run': '1' }));
    const texto = await r.text();
    expect(r.status).toBe(200);
    expect(texto).toContain('fb@assinatura');
    expect(texto).not.toContain('fa@');
    expect(texto).not.toContain('fora do escopo');
  });

  it('quem não recebe o arquivo nem é tentado, e quem recebe o leva inteiro', async () => {
    // O estágio 1 do combo (modelo que o motor não sabe que lê arquivo) sai do plano: antes ele era chamado, e sem erro
    // do provedor a resposta voltaria sem o modelo ter visto nada.
    await db().provider.update({ where: { id: 'fb' }, data: { models: ['modelo-a', 'claude-opus-5-5'] } });
    await db().comboStage.updateMany({ where: { comboId: 'combo-x', position: 1 }, data: { model: 'claude-opus-5-5' } });
    invalidarFoto();
    const imagem = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } };
    const pdf = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' } };
    const r = await messages(pedir('/v1/messages', { model: 'combo-x', max_tokens: 10, messages: [{ role: 'user', content: [imagem, pdf, { type: 'text', text: 'o que é isto?' }] }] }));
    expect(r.status, await r.text()).toBe(200);
    expect(provedor.pedidos.map((p) => p.corpo.model)).toEqual(['claude-opus-5-5']);
    const chegou = JSON.stringify(provedor.pedidos.at(-1)!.corpo.messages);
    expect(chegou).toContain(imagem.source.data);
    expect(chegou).toContain(pdf.source.data);
  });

  it('arquivo que ninguém da rota recebe: 400 anexo_sem_suporte, e nada vai ao provedor', async () => {
    const parte = { type: 'file', file: { filename: 'a.pdf', file_data: 'data:application/pdf;base64,JVBERi0=' } };
    const r = await chatCompletions(pedir('/v1/chat/completions', { model: 'modelo-a', messages: [{ role: 'user', content: [parte, { type: 'text', text: 'resuma' }] }] }));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { code: 'anexo_sem_suporte', message: expect.stringContaining('PDF ou arquivo') } });
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('erro e rastro saem no idioma da instância; o código é o mesmo', async () => {
    await db().settings.update({ where: { id: 1 }, data: { data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 }, prefs: { idioma: 'en' } } } });
    invalidarFoto();
    const semChave = await messages(pedir('/v1/messages', { model: 'modelo-a', messages: mensagens }, { authorization: 'Bearer mr_live_errada' }));
    expect(await semChave.json()).toMatchObject({ error: { message: 'Invalid API key.' } });
    const semModelo = await chatCompletions(pedir('/v1/chat/completions', { model: 'nao-existe', messages: mensagens }));
    expect(await semModelo.json()).toMatchObject({ error: { code: 'modelo_desconhecido', message: expect.stringMatching(/^No connected provider serves "nao-existe"\./) } });
    await descarregarRegistros();
    const registro = await db().requestLog.findFirstOrThrow({ where: { requestedModel: 'nao-existe' } });
    expect(registro.trace).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'bloqueio', titulo: 'Request refused' })]));
  });

  it('count_tokens estima localmente', async () => {
    const r = await contarTokensRota(pedir('/v1/messages/count_tokens', { model: 'x', messages: [{ role: 'user', content: 'a'.repeat(400) }] }));
    expect(await r.json()).toEqual({ input_tokens: 100 });
  });
});

describe('responses (Codex)', () => {
  it('com stream: eventos da Responses API até o response.completed, e o uso registrado', async () => {
    const r = await responses(pedir('/v1/responses', { model: 'fa/modelo-a@boa', input: 'Diga olá', stream: true }, { 'user-agent': 'codex_cli_rs/0.80.0' }));
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).toContain('response.output_text.delta');
    expect(texto).toContain('response.completed');
    await new Promise((resolver) => setTimeout(resolver, 20));
    await descarregarRegistros();
    expect(await db().requestLog.findFirst()).toMatchObject({ endpoint: '/v1/responses', clientName: 'Codex', status: 200, stream: true, inputTokens: 12 });
  });
});

describe('models', () => {
  it('lista o que a chave alcança; formato Anthropic quando o cliente manda anthropic-version', async () => {
    const r = await models(new Request('http://x/v1/models', { headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01' } }));
    const corpo = await r.json();
    const ids = corpo.data.map((m: { id: string }) => m.id);
    expect(ids).toContain('combo-x');
    expect(ids).toContain('modelo-a');
    expect(corpo.data[0].type).toBe('model');
  });
});
