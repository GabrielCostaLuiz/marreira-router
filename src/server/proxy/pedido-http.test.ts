import { describe, expect, it } from 'vitest';
import { anexosDoPedido, cabecalhoLigado, custoDaEntrada, custoDoUso, estrategiaDoCabecalho, ipDoCliente, lerCorpoCru, lerObjetoJson, listaDoCabecalho, nomeDoCliente, sessaoDoPedido, temImagem, temVideo } from './pedido-http';

describe('ipDoCliente', () => {
  const h = (xff: string) => new Headers({ 'x-forwarded-for': xff });

  it('exposto direto (0 proxies): nada do cabeçalho vale, nem forjado como 127.0.0.1', () => {
    expect(ipDoCliente(h('127.0.0.1'), 0)).toBeNull();
    expect(ipDoCliente(new Headers({ 'x-real-ip': '127.0.0.1' }), 0)).toBeNull();
  });

  it('atrás de 1 proxy que acrescenta (nginx): o último, que ele escreveu; o forjado antes não vale', () => {
    expect(ipDoCliente(h('127.0.0.1, 177.12.40.9'), 1)).toBe('177.12.40.9');
  });

  it('atrás de 1 proxy que reescreve (Caddy): o único item', () => {
    expect(ipDoCliente(h('177.12.40.9'), 1)).toBe('177.12.40.9');
  });

  it('atrás de 2 proxies (Cloudflare → Caddy): o escrito pelo mais externo', () => {
    expect(ipDoCliente(h('127.0.0.1, 177.12.40.9, 172.70.1.2'), 2)).toBe('177.12.40.9');
  });

  it('lista mais curta que os proxies declarados: desconhecido (não adivinha)', () => {
    expect(ipDoCliente(h('177.12.40.9'), 2)).toBeNull();
  });

  it('x-real-ip só vale atrás de exatamente 1 proxy e sem X-Forwarded-For', () => {
    expect(ipDoCliente(new Headers({ 'x-real-ip': '10.0.0.2' }), 1)).toBe('10.0.0.2');
    expect(ipDoCliente(new Headers(), 1)).toBeNull();
  });
});

describe('temImagem', () => {
  it('reconhece imagem nos três formatos', () => {
    expect(temImagem({ messages: [{ role: 'user', content: [{ type: 'text', text: 'oi' }, { type: 'image_url', image_url: { url: 'data:' } }] }] })).toBe(true);
    expect(temImagem({ messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64' } }] }] })).toBe(true);
    expect(temImagem({ input: [{ role: 'user', content: [{ type: 'input_image', image_url: 'x' }] }] })).toBe(true);
  });

  it('texto puro e resultado de ferramenta sem imagem: não', () => {
    expect(temImagem({ messages: [{ role: 'user', content: 'olá' }] })).toBe(false);
    expect(temImagem({ messages: [{ role: 'user', content: [{ type: 'tool_result', content: [{ type: 'text', text: 'ok' }] }] }] })).toBe(false);
  });

  it('imagem dentro do resultado de ferramenta (print de tela do Claude Code): sim', () => {
    expect(temImagem({ messages: [{ role: 'user', content: [{ type: 'tool_result', content: [{ type: 'image', source: {} }] }] }] })).toBe(true);
  });
});

describe('cabeçalhos e cliente', () => {
  it('nomeDoCliente', () => {
    expect(nomeDoCliente('claude-cli/2.4.1 (external, cli)')).toBe('Claude Code');
    expect(nomeDoCliente('codex_cli_rs/0.80.0')).toBe('Codex');
    expect(nomeDoCliente('GeminiCLI/0.71.1/gemini-4-neon-high (linux; x64; terminal)')).toBe('Gemini CLI');
    expect(nomeDoCliente('Mozilla/5.0')).toBeNull();
  });

  it('listas, estratégia e liga/desliga', () => {
    expect(listaDoCabecalho(' principal, time-b ,, ')).toEqual(['principal', 'time-b']);
    expect(listaDoCabecalho(null)).toEqual([]);
    // X-MR-Session manda; vazio ou ausente cai na sessão deduzida pelo motor.
    expect(sessaoDoPedido(' repo-api#feat-42 ', () => 'deduzida')).toBe('repo-api#feat-42');
    expect(sessaoDoPedido('  ', () => 'deduzida')).toBe('deduzida');
    expect(sessaoDoPedido(null, () => null)).toBeNull();
    expect(sessaoDoPedido('x'.repeat(500), () => null)).toHaveLength(200);
    expect(estrategiaDoCabecalho('Round-Robin')).toBe('round-robin');
    expect(estrategiaDoCabecalho('melhor')).toBeNull();
    expect(cabecalhoLigado('1')).toBe(true);
    expect(cabecalhoLigado('0')).toBe(false);
    expect(cabecalhoLigado(null)).toBe(false);
  });
});

describe('custoDoUso', () => {
  const opus = { id: 'o', nome: 'o', contexto: 1, capacidades: [], precoEntrada: 5, precoSaida: 25 };

  it('entrada sem cache + saída', () => {
    expect(custoDoUso({ entrada: 1_000_000, saida: 100_000, cache: 0, escritaDeCache: 0 }, opus)).toBe(7.5);
  });

  it('cache sai a 10% do preço de entrada', () => {
    expect(custoDoUso({ entrada: 1_000_000, saida: 0, cache: 800_000, escritaDeCache: 0 }, opus)).toBe(1.4);
  });

  it('gravação de cache sai a 125%, e nunca passa do que sobrou da entrada', () => {
    expect(custoDoUso({ entrada: 1_000_000, saida: 0, cache: 0, escritaDeCache: 800_000 }, opus)).toBe(6);
    expect(custoDoUso({ entrada: 1_000_000, saida: 0, cache: 800_000, escritaDeCache: 900_000 }, opus)).toBe(1.65);
    expect(custoDaEntrada({ entrada: 1_000_000, saida: 100_000, cache: 0, escritaDeCache: 0 }, opus)).toBe(5);
  });

  it('sem uso relatado ou sem preço no catálogo: null (nunca zero no lugar de "não sei")', () => {
    expect(custoDoUso(null, opus)).toBeNull();
    expect(custoDoUso({ entrada: 10, saida: 10, cache: 0, escritaDeCache: 0 }, undefined)).toBeNull();
  });
});

describe('corpo do pedido com teto', () => {
  const pedido = (corpo: BodyInit, cabecalhos: Record<string, string> = {}) => new Request('http://x/v1/chat/completions', { method: 'POST', headers: cabecalhos, body: corpo, duplex: 'half' } as RequestInit);
  /** Corpo em pedaços, sem `Content-Length`: o teto só aparece lendo. */
  const emPedacos = (pedacos: number, tamanho: number) => {
    let enviados = 0;
    return new ReadableStream<Uint8Array>({
      pull(controle) {
        if (enviados++ < pedacos) controle.enqueue(new Uint8Array(tamanho).fill(32));
        else controle.close();
      },
    });
  };

  it('objeto JSON dentro do teto volta como objeto; o que não é objeto volta null', async () => {
    expect(await lerObjetoJson(pedido('{"model":"a","n":1}'), 100)).toEqual({ model: 'a', n: 1 });
    expect(await lerObjetoJson(pedido('\ufeff{"model":"a"}'), 100)).toEqual({ model: 'a' });
    expect(await lerObjetoJson(pedido('[1,2]'), 100)).toBeNull();
    expect(await lerObjetoJson(pedido('"texto"'), 100)).toBeNull();
    expect(await lerObjetoJson(pedido('{quebrado'), 100)).toBeNull();
    expect(await lerObjetoJson(new Request('http://x/', { method: 'POST' }), 100)).toBeNull();
  });

  it('tamanho declarado acima do teto: recusa sem ler', async () => {
    const r = pedido('{}', { 'content-length': '101' });
    expect(await lerObjetoJson(r, 100)).toBe('grande');
    expect(r.bodyUsed).toBe(false);
  });

  it('sem tamanho declarado (ou declarado a menos): para de ler ao passar do teto', async () => {
    expect(await lerCorpoCru(pedido(emPedacos(10, 50)), 100)).toBeNull();
    expect(await lerCorpoCru(pedido(emPedacos(10, 50), { 'content-length': '5' }), 100)).toBeNull();
    expect((await lerCorpoCru(pedido(emPedacos(2, 50)), 100))?.byteLength).toBe(100);
  });
});

describe('anexosDoPedido', () => {
  const com = (bloco: object) => ({ messages: [{ role: 'user', content: [bloco] }] });

  it('PDF e arquivo nos formatos OpenAI, Responses, Anthropic e Gemini', () => {
    expect(anexosDoPedido(com({ type: 'file', file: { file_data: 'x' } }))).toEqual(['pdf']);
    expect(anexosDoPedido({ input: [{ role: 'user', content: [{ type: 'input_file', file_data: 'x' }] }] })).toEqual(['pdf']);
    expect(anexosDoPedido(com({ type: 'document', source: {} }))).toEqual(['pdf']);
    expect(anexosDoPedido({ contents: [{ parts: [{ inlineData: { mimeType: 'application/pdf', data: 'x' } }] }] })).toEqual(['pdf']);
  });

  it('áudio, e vários no mesmo pedido, inclusive no histórico', () => {
    expect(anexosDoPedido({ messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: {} }] }, { role: 'user', content: [{ type: 'image_url', image_url: {} }] }] }).sort()).toEqual(['audio', 'imagem']);
    expect(anexosDoPedido({ contents: [{ parts: [{ inlineData: { mimeType: 'audio/wav', data: 'x' } }] }] })).toEqual(['audio']);
  });

  it('o inverso: esquema de ferramenta com type "file" e texto simples não são anexo', () => {
    expect(anexosDoPedido({ messages: [{ role: 'user', content: 'oi' }], tools: [{ type: 'function', function: { parameters: { type: 'object', properties: { alvo: { type: 'file' } } } } }] })).toEqual([]);
  });
});

describe('vídeo no pedido', () => {
  const com = (bloco: unknown) => ({ messages: [{ role: 'user', content: [{ type: 'text', text: 'oi' }, bloco] }] });

  it('reconhece o vídeo nos formatos que chegam, sem contar como imagem', () => {
    for (const bloco of [
      { type: 'image_url', image_url: { url: 'data:video/mp4;base64,AAAA' } },
      { type: 'video_url', video_url: { url: 'https://exemplo/v.mp4' } },
      { type: 'file', file: { file_data: 'data:video/mp4;base64,AAAA' } },
      { inlineData: { mimeType: 'video/mp4', data: 'AAAA' } },
    ]) {
      expect(temVideo(com(bloco))).toBe(true);
      expect(temImagem(com(bloco))).toBe(false);
    }
  });

  it('imagem continua imagem, e texto não é vídeo', () => {
    const imagem = com({ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } });
    expect(temImagem(imagem)).toBe(true);
    expect(temVideo(imagem)).toBe(false);
    expect(temVideo(com({ type: 'text', text: 'data:video/mp4' }))).toBe(false);
  });
});
