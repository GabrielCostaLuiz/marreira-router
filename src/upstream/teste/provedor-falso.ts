// Provedor de mentira para os testes: um servidor HTTP local que fala o formato da OpenAI (`/v1/chat/completions` e
// `/v1/embeddings`) e o da Anthropic (`/v1/messages`), com e sem stream. O cenário vem no NOME do modelo pedido:
//   erro-429 · erro-500 · erro-401 → responde com esse status
//   sem-saldo                      → como a Anthropic com o crédito acabado: 400 `invalid_request_error`, não 402
//   lento-<ms>                    → espera <ms> antes de responder (stream: espera entre o 1º e o 2º pedaço)
//   mudo-<ms>                      → espera <ms> antes de mandar QUALQUER byte, até o cabeçalho (stream ou não)
//   oscila-<tag>                   → o PRIMEIRO pedido de cada tag responde 500; os seguintes, sucesso (falha passageira)
//   sem-uso                        → responde sem o campo `usage` (o motor precisa estimar)
//   qualquer outro                 → sucesso, com o texto "Olá mundo"
// GET /v1/models devolve MODELOS_LISTADOS no formato da OpenAI (o buscador de modelos do painel lê daqui).
// O `model` da resposta é sempre MODELO_SERVIDO, para os testes verem o que o motor faz com ele.
// `cancelados` guarda o modelo de cada pedido cuja conexão o roteador fechou antes de a resposta terminar.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const MODELO_SERVIDO = 'modelo-servido-de-verdade';
export const TEXTO = ['Olá', ' mundo'];
export const MODELOS_LISTADOS = [
  { id: 'modelo-a', object: 'model', owned_by: 'falso' },
  { id: 'modelo-novo', object: 'model', owned_by: 'falso', name: 'Modelo Novo', context_length: 32_000 },
];

export type PedidoRecebido = { caminho: string; corpo: Record<string, unknown>; cabecalhos: IncomingMessage['headers'] };

export type ProvedorFalso = {
  url: string;
  pedidos: PedidoRecebido[];
  cancelados: string[];
  fechar(): Promise<void>;
};

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

function lerCorpo(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolver, rejeitar) => {
    let texto = '';
    req.setEncoding('utf8');
    req.on('data', (pedaco) => (texto += pedaco));
    req.on('end', () => {
      try {
        resolver(texto ? (JSON.parse(texto) as Record<string, unknown>) : {});
      } catch (erro) {
        rejeitar(erro);
      }
    });
    req.on('error', rejeitar);
  });
}

function json(res: ServerResponse, status: number, corpo: unknown, extras: Record<string, string> = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...extras });
  res.end(JSON.stringify(corpo));
}

function sse(res: ServerResponse) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
}

async function responderOpenAI(res: ServerResponse, corpo: Record<string, unknown>, atrasoMs: number) {
  const semUso = String(corpo.model ?? '').includes('sem-uso');
  const uso = semUso ? undefined : { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15, prompt_tokens_details: { cached_tokens: 4 } };
  if (corpo.stream !== true) {
    if (atrasoMs) await esperar(atrasoMs);
    return json(res, 200, {
      id: 'chatcmpl-falso',
      object: 'chat.completion',
      created: 1_790_000_000,
      model: MODELO_SERVIDO,
      choices: [{ index: 0, message: { role: 'assistant', content: TEXTO.join('') }, finish_reason: 'stop' }],
      usage: uso,
    });
  }
  sse(res);
  const base = { id: 'chatcmpl-falso', object: 'chat.completion.chunk', created: 1_790_000_000, model: MODELO_SERVIDO };
  const enviar = (dados: unknown) => res.write(`data: ${JSON.stringify(dados)}\n\n`);
  enviar({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: TEXTO[0] }, finish_reason: null }] });
  if (atrasoMs) await esperar(atrasoMs);
  enviar({ ...base, choices: [{ index: 0, delta: { content: TEXTO[1] }, finish_reason: null }] });
  enviar({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
  // Como a OpenAI faz com `stream_options.include_usage`: o uso vem num pedaço próprio, DEPOIS do finish_reason.
  if (uso) enviar({ ...base, choices: [], usage: uso });
  res.end('data: [DONE]\n\n');
}

async function responderAnthropic(res: ServerResponse, corpo: Record<string, unknown>, atrasoMs: number) {
  const uso = { input_tokens: 8, output_tokens: 3, cache_read_input_tokens: 4, cache_creation_input_tokens: 0 };
  if (corpo.stream !== true) {
    if (atrasoMs) await esperar(atrasoMs);
    return json(res, 200, {
      id: 'msg_falso',
      type: 'message',
      role: 'assistant',
      model: MODELO_SERVIDO,
      content: [{ type: 'text', text: TEXTO.join('') }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: uso,
    });
  }
  sse(res);
  const enviar = (evento: string, dados: unknown) => res.write(`event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`);
  enviar('message_start', {
    type: 'message_start',
    message: { id: 'msg_falso', type: 'message', role: 'assistant', model: MODELO_SERVIDO, content: [], stop_reason: null, usage: { ...uso, output_tokens: 1 } },
  });
  enviar('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
  enviar('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: TEXTO[0] } });
  if (atrasoMs) await esperar(atrasoMs);
  enviar('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: TEXTO[1] } });
  enviar('content_block_stop', { type: 'content_block_stop', index: 0 });
  enviar('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 3 } });
  enviar('message_stop', { type: 'message_stop' });
  res.end();
}

export async function iniciarProvedorFalso(): Promise<ProvedorFalso> {
  const pedidos: PedidoRecebido[] = [];
  const cancelados: string[] = [];
  const oscilaram = new Set<string>();
  const servidor = createServer(async (req, res) => {
    try {
      const corpo = await lerCorpo(req);
      const caminho = (req.url ?? '').split('?')[0] ?? '';
      pedidos.push({ caminho, corpo, cabecalhos: req.headers });
      const modelo = String(corpo.model ?? '');
      // Erro por modelo (`erro-429`) ou por CONTA: a chave com `erro-NNN` falha em qualquer modelo (é o que permite
      // testar a troca de conta dentro do mesmo estágio).
      const credencial = String(req.headers.authorization ?? req.headers['x-api-key'] ?? '');
      const erro = /erro-(\d{3})/.exec(modelo) ?? /erro-(\d{3})/.exec(credencial);
      if (modelo.includes('sem-saldo') || credencial.includes('sem-saldo')) {
        const mensagem = 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.';
        if (caminho.endsWith('/messages')) return json(res, 400, { type: 'error', error: { type: 'invalid_request_error', message: mensagem } });
        return json(res, 400, { error: { message: mensagem, type: 'invalid_request_error', code: 'invalid_request_error' } });
      }
      if (erro) {
        const status = Number(erro[1]);
        const extras: Record<string, string> = status === 429 ? { 'retry-after': '30' } : {};
        const mensagem = status === 429 ? 'Rate limit reached for requests' : status === 401 ? 'Invalid API key' : 'Upstream exploded';
        if (caminho.endsWith('/messages')) return json(res, status, { type: 'error', error: { type: 'api_error', message: mensagem } }, extras);
        return json(res, status, { error: { message: mensagem, type: 'api_error', code: String(status) } }, extras);
      }
      const oscila = /oscila-([\w-]+)/.exec(modelo)?.[1];
      if (oscila && !oscilaram.has(oscila)) {
        oscilaram.add(oscila);
        return json(res, 500, { error: { message: 'Upstream hiccup', type: 'api_error', code: '500' } });
      }
      res.on('close', () => {
        if (!res.writableFinished) cancelados.push(modelo);
      });
      const mudo = Number(/mudo-(\d+)/.exec(modelo)?.[1] ?? 0);
      if (mudo) await esperar(mudo);
      if (res.destroyed) return;
      const atraso = Number(/lento-(\d+)/.exec(modelo)?.[1] ?? 0);
      if (req.method === 'GET' && caminho.endsWith('/models')) return json(res, 200, { object: 'list', data: MODELOS_LISTADOS });
      if (caminho.endsWith('/chat/completions')) return await responderOpenAI(res, corpo, atraso);
      if (caminho.endsWith('/messages')) return await responderAnthropic(res, corpo, atraso);
      if (caminho.endsWith('/embeddings')) {
        const entradas = Array.isArray(corpo.input) ? corpo.input : [corpo.input];
        return json(res, 200, { object: 'list', model: MODELO_SERVIDO, data: entradas.map((_, index) => ({ object: 'embedding', index, embedding: [0.1, 0.2, 0.3] })), usage: { prompt_tokens: 5, total_tokens: 5 } });
      }
      return json(res, 404, { error: { message: `rota desconhecida ${caminho}` } });
    } catch (erro) {
      json(res, 500, { error: { message: String(erro) } });
    }
  });
  await new Promise<void>((resolver) => servidor.listen(0, '127.0.0.1', resolver));
  const { port } = servidor.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    pedidos,
    cancelados,
    fechar: () =>
      new Promise((resolver) => {
        servidor.closeAllConnections();
        servidor.close(() => resolver());
      }),
  };
}
