// Suíte de CONTRATO do motor do 9router: o que o executor do Marreira Router assume que o motor faz. Roda contra um
// provedor de mentira local (sem conta real). Depois de um `scripts/sync-9router.mjs`, se algo aqui quebrar, o motor
// novo mudou de comportamento: decidir se adapta a fachada ou se segura o sync.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { definirBackendKv, backendEmMemoria } from './shims/kvStore';
import { comTentativa, detectFormatByEndpoint, FORMATS, handleChatCore, type DetalheDaTentativa, type UsoDeTokens } from './index';
import { iniciarProvedorFalso, MODELO_SERVIDO, type ProvedorFalso } from './teste/provedor-falso';

const OPENAI_COMPAT = 'openai-compatible-chat-teste';
const ANTHROPIC_COMPAT = 'anthropic-compatible-teste';

let provedor: ProvedorFalso;

beforeAll(async () => {
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

afterAll(async () => {
  await provedor.fechar();
});

type Chamada = {
  endpoint: '/v1/chat/completions' | '/v1/messages' | '/v1/responses';
  provider: string;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
};

/** Chama o motor como o executor fará: uma tentativa, uma conta, dentro do contexto da tentativa. */
async function chamar({ endpoint, provider, body, headers = {} }: Chamada) {
  const usos: UsoDeTokens[] = [];
  const detalhes: DetalheDaTentativa[] = [];
  const model = String(body.model);
  const resultado = await comTentativa({ id: 't1', aoUsar: (u) => usos.push(u), aoDetalhar: (d) => detalhes.push(d) }, () =>
    handleChatCore({
      body: { ...body, model: `${provider}/${model}` },
      modelInfo: { provider, model },
      credentials: { apiKey: 'chave-falsa', providerSpecificData: { baseUrl: `${provedor.url}/v1` } },
      clientRawRequest: { endpoint, body, headers },
      connectionId: 'conta-teste',
      userAgent: headers['user-agent'] ?? 'teste',
      sourceFormatOverride: detectFormatByEndpoint(endpoint, body) ?? FORMATS.OPENAI,
    }),
  );
  return { resultado, usos, detalhes, ultimoPedido: () => provedor.pedidos.at(-1) };
}

async function corpoJson(resultado: Awaited<ReturnType<typeof handleChatCore>>) {
  expect(resultado.success).toBe(true);
  if (!resultado.success) throw new Error('falhou');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- o corpo muda de forma conforme o formato (chat.completion, Message, response) e cada expect inspeciona um campo
  return (await resultado.response.json()) as Record<string, any>;
}

async function corpoTexto(resultado: Awaited<ReturnType<typeof handleChatCore>>) {
  expect(resultado.success).toBe(true);
  if (!resultado.success) throw new Error('falhou');
  return resultado.response.text();
}

const mensagens = [{ role: 'user', content: 'Diga olá' }];

describe('cliente OpenAI (/v1/chat/completions) → upstream compatível com OpenAI', () => {
  it('sem stream: devolve chat.completion em JSON e relata o uso à tentativa', async () => {
    const { resultado, usos } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', messages: mensagens, stream: false } });
    const corpo = await corpoJson(resultado);
    expect(corpo.object).toBe('chat.completion');
    expect(corpo.choices[0].message.content).toBe('Olá mundo');
    expect(usos.at(-1)).toMatchObject({ entrada: 12, saida: 3, cache: 4 });
  });

  it('com stream: devolve SSE com os pedaços e [DONE], e relata o uso ao fim do stream (fora do run do contexto)', async () => {
    const { resultado, usos } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', messages: mensagens, stream: true } });
    const texto = await corpoTexto(resultado);
    expect(texto).toContain('data: ');
    expect(texto).toContain('Olá');
    expect(texto).toContain(' mundo');
    expect(texto).toContain('[DONE]');
    // O uso vem DEPOIS do finish_reason (como na OpenAI): sem o patch 001, a estimativa (chars/4 + 2000) venceria.
    expect(usos.at(-1)).toEqual({ entrada: 12, saida: 3, cache: 4, criacaoDeCache: 0, raciocinio: 0, estimado: false });
  });

  it('upstream sem uso nenhum, com stream: o motor estima e o registro sai marcado como estimativa (patch 002)', async () => {
    const { resultado, usos } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: 'gpt-sem-uso', messages: mensagens, stream: true } });
    await corpoTexto(resultado);
    expect(usos).toHaveLength(1);
    expect(usos[0]?.estimado).toBe(true);
    expect(usos[0]?.saida).toBeGreaterThan(0);
  });

  it('upstream sem uso nenhum, sem stream: o motor NÃO relata uso (o executor registra "não relatado", nunca zero)', async () => {
    const { resultado, usos } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: 'gpt-sem-uso', messages: mensagens, stream: false } });
    await corpoJson(resultado);
    expect(usos).toHaveLength(0);
  });

  it('o `model` da resposta é o que o upstream diz ter servido (base para o X-MR-Served honesto)', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', messages: mensagens, stream: false } });
    const corpo = await corpoJson(resultado);
    expect(corpo.model).toBe(MODELO_SERVIDO);
  });
});

describe('cliente Anthropic (/v1/messages)', () => {
  it('sem stream, upstream OpenAI: devolve um Message da Anthropic, não chat.completion (defeito 1 do 9router)', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/messages', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', max_tokens: 100, messages: mensagens, stream: false } });
    const corpo = await corpoJson(resultado);
    expect(corpo.object).toBeUndefined();
    expect(corpo.type).toBe('message');
    expect(corpo.role).toBe('assistant');
    expect(corpo.content?.[0]).toMatchObject({ type: 'text', text: 'Olá mundo' });
    expect(corpo.stop_reason).toBe('end_turn');
  });

  it('com stream, upstream OpenAI: devolve os eventos da Anthropic', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/messages', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', max_tokens: 100, messages: mensagens, stream: true } });
    const texto = await corpoTexto(resultado);
    expect(texto).toContain('event: message_start');
    expect(texto).toContain('text_delta');
    expect(texto).toContain('event: message_stop');
  });

  it('sem stream, upstream Anthropic: Message de volta', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/messages', provider: ANTHROPIC_COMPAT, body: { model: 'claude-teste', max_tokens: 100, messages: mensagens, stream: false } });
    const corpo = await corpoJson(resultado);
    expect(corpo.type).toBe('message');
    expect(corpo.content?.[0]?.text).toBe('Olá mundo');
  });

  it('a instrução de sistema chega ao upstream OpenAI como mensagem de sistema', async () => {
    const { resultado, ultimoPedido } = await chamar({
      endpoint: '/v1/messages',
      provider: OPENAI_COMPAT,
      body: { model: 'gpt-teste', max_tokens: 100, system: 'Responda só em JSON.', messages: mensagens, stream: false },
    });
    await corpoJson(resultado);
    const enviadas = ultimoPedido()?.corpo.messages as Array<{ role: string; content: unknown }>;
    expect(enviadas[0]?.role).toBe('system');
    expect(JSON.stringify(enviadas[0]?.content)).toContain('Responda só em JSON.');
  });

  it('pedido SEM o campo stream: o motor responde em stream (o executor normaliza antes de chamar, defeito 3)', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/messages', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', max_tokens: 100, messages: mensagens } });
    expect(resultado.success).toBe(true);
    if (!resultado.success) return;
    expect(resultado.response.headers.get('content-type') ?? '').toContain('text/event-stream');
    await resultado.response.text();
  });
});

describe('cliente OpenAI → upstream compatível com Anthropic', () => {
  it('sem stream: chat.completion de volta', async () => {
    const { resultado, ultimoPedido } = await chamar({ endpoint: '/v1/chat/completions', provider: ANTHROPIC_COMPAT, body: { model: 'claude-teste', messages: mensagens, stream: false } });
    const corpo = await corpoJson(resultado);
    expect(ultimoPedido()?.caminho).toBe('/v1/messages');
    expect(corpo.object).toBe('chat.completion');
    expect(corpo.choices[0].message.content).toBe('Olá mundo');
  });
});

describe('cliente Responses (/v1/responses, Codex) → upstream compatível com OpenAI', () => {
  it('sem stream: devolve um objeto response com o texto', async () => {
    const { resultado } = await chamar({ endpoint: '/v1/responses', provider: OPENAI_COMPAT, body: { model: 'gpt-teste', input: 'Diga olá', stream: false } });
    const corpo = await corpoJson(resultado);
    expect(corpo.object).toBe('response');
    expect(JSON.stringify(corpo.output)).toContain('Olá mundo');
  });
});

describe('JSON schema pedido pelo cliente chega ao upstream no modo nativo dele (patch 004)', () => {
  const schema = {
    type: 'object',
    properties: {
      nome: { type: 'string', minLength: 2, maxLength: 40 },
      idade: { type: 'integer', minimum: 0 },
      etiquetas: { type: 'array', items: { type: 'string' }, maxItems: 5 },
      mapa: { type: 'object', additionalProperties: { type: 'string' } },
    },
    required: ['nome', 'idade'],
  };
  const formatoOpenAI = { type: 'json_schema', json_schema: { name: 'pessoa', schema, strict: true } };

  it('OpenAI → Claude: vira output_config.format no subconjunto do Claude, não um pedido no prompt de sistema', async () => {
    const { ultimoPedido } = await chamar({
      endpoint: '/v1/chat/completions',
      provider: ANTHROPIC_COMPAT,
      body: { model: 'claude-teste', messages: mensagens, stream: false, response_format: formatoOpenAI, reasoning_effort: 'high' },
    });
    const enviado = ultimoPedido()?.corpo as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- corpo do upstream
    expect(enviado.output_config?.format?.type).toBe('json_schema');
    const enviadoSchema = enviado.output_config.format.schema;
    // fechado onde o cliente não disse nada; o mapa explícito fica como veio (o Claude responde 400, honesto)
    expect(enviadoSchema.additionalProperties).toBe(false);
    expect(enviadoSchema.properties.mapa.additionalProperties).toEqual({ type: 'string' });
    // limites que o Claude recusa saem; o resto do schema fica
    expect(enviadoSchema.properties.nome).toEqual({ type: 'string' });
    expect(enviadoSchema.properties.idade).toEqual({ type: 'integer' });
    expect(enviadoSchema.properties.etiquetas).toEqual({ type: 'array', items: { type: 'string' } });
    expect(enviadoSchema.required).toEqual(['nome', 'idade']);
    expect(JSON.stringify(enviado.system ?? '')).not.toContain('JSON schema');
  });

  it('OpenAI → upstream de Responses (Codex): vira text.format', async () => {
    const { ultimoPedido } = await chamar({
      endpoint: '/v1/chat/completions',
      provider: 'openai-compatible-responses-teste',
      body: { model: 'gpt-teste', messages: mensagens, stream: false, response_format: formatoOpenAI },
    });
    expect(ultimoPedido()?.caminho).toBe('/v1/responses');
    expect(ultimoPedido()?.corpo.text).toMatchObject({ format: { type: 'json_schema', name: 'pessoa', schema, strict: true } });
  });

  // Compatível com OpenAI cadastrado pelo usuário: o executor do motor rebaixa json_schema para json_object + o schema no
  // prompt (muitos servidores compatíveis não têm o modo). O que se prova aqui é que o schema ATRAVESSOU a tradução.
  const schemaNoPrompt = (corpo: Record<string, unknown> | undefined) => JSON.stringify((corpo?.messages as Array<{ role: string }>)?.find((m) => m.role === 'system'));

  it('Responses (Codex) → upstream OpenAI: text.format vira response_format', async () => {
    const { ultimoPedido } = await chamar({
      endpoint: '/v1/responses',
      provider: OPENAI_COMPAT,
      body: { model: 'gpt-teste', input: 'Diga olá', stream: false, text: { format: { type: 'json_schema', name: 'pessoa', schema, strict: true } } },
    });
    expect(ultimoPedido()?.corpo.response_format).toEqual({ type: 'json_object' });
    expect(schemaNoPrompt(ultimoPedido()?.corpo)).toContain('etiquetas');
  });

  it('Claude → upstream OpenAI: output_config.format vira response_format', async () => {
    const { ultimoPedido } = await chamar({
      endpoint: '/v1/messages',
      provider: OPENAI_COMPAT,
      body: { model: 'gpt-teste', max_tokens: 100, messages: mensagens, stream: false, output_config: { format: { type: 'json_schema', schema } } },
    });
    expect(ultimoPedido()?.corpo.response_format).toEqual({ type: 'json_object' });
    expect(schemaNoPrompt(ultimoPedido()?.corpo)).toContain('etiquetas');
  });

  it('json_object (sem schema) segue como antes: pedido no prompt para o Claude, que não tem esse modo', async () => {
    const { ultimoPedido } = await chamar({
      endpoint: '/v1/chat/completions',
      provider: ANTHROPIC_COMPAT,
      body: { model: 'claude-teste', messages: mensagens, stream: false, response_format: { type: 'json_object' } },
    });
    const enviado = ultimoPedido()?.corpo as Record<string, unknown>;
    expect(enviado.output_config).toBeUndefined();
    expect(JSON.stringify(enviado.system)).toContain('valid JSON');
  });
});

describe('erros do upstream viram resultado sem sucesso, com o status (base dos portões de avanço)', () => {
  it.each([
    ['erro-429', 429],
    ['erro-500', 500],
    ['erro-401', 401],
  ])('%s → status %i', async (modelo, status) => {
    const { resultado } = await chamar({ endpoint: '/v1/chat/completions', provider: OPENAI_COMPAT, body: { model: modelo, messages: mensagens, stream: false } });
    expect(resultado.success).toBe(false);
    if (resultado.success) return;
    expect(resultado.status).toBe(status);
  });
});
