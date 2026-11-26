import { describe, expect, it } from 'vitest';
import { comKeepAlive, type FimDoStream } from './keepalive';

const texto = new TextEncoder();
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

/** Stream que manda os pedaços com as pausas dadas (ms antes de cada um). */
function lento(pedacos: Array<[number, string]>): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controle) {
      for (const [pausa, conteudo] of pedacos) {
        await esperar(pausa);
        controle.enqueue(texto.encode(conteudo));
      }
      controle.close();
    },
  });
}

describe('comKeepAlive', () => {
  it('no silêncio, manda `event: ping` entre eventos (formato Anthropic) e o fim relata bytes e primeiro byte', async () => {
    let fim: FimDoStream | null = null;
    const corpo = comKeepAlive(lento([[0, 'event: message_start\ndata: {}\n\n'], [900, 'event: message_stop\ndata: {}\n\n']]), {
      intervaloMs: 250,
      formato: 'anthropic',
      aoTerminar: (f) => (fim = f),
    });
    const saida = await new Response(corpo).text();
    expect(saida.startsWith('event: message_start')).toBe(true);
    expect(saida).toContain('event: ping\ndata: {"type":"ping"}\n\n');
    expect(saida.endsWith('event: message_stop\ndata: {}\n\n')).toBe(true);
    expect(fim).toMatchObject({ motivo: 'fim' });
    expect((fim as FimDoStream | null)?.primeiroByteEm).not.toBeNull();
  });

  it('formato OpenAI: comentário SSE, que os clientes ignoram', async () => {
    const saida = await new Response(comKeepAlive(lento([[0, 'data: {}\n\n'], [800, 'data: [DONE]\n\n']]), { intervaloMs: 250, formato: 'comentario' })).text();
    expect(saida).toContain(': keep-alive\n\n');
  });

  it('nunca corta um evento ao meio: com o último pedaço sem `\\n\\n`, o ping espera', async () => {
    const saida = await new Response(comKeepAlive(lento([[0, 'data: {"meio'], [800, '":1}\n\n']]), { intervaloMs: 250, formato: 'comentario' })).text();
    expect(saida).toBe('data: {"meio":1}\n\n');
  });

  it('o fim do evento chegando num pedaço separado, de 1 byte, ainda conta como fronteira', async () => {
    const saida = await new Response(comKeepAlive(lento([[0, 'data: {}\n'], [0, '\n'], [800, 'data: [DONE]\n\n']]), { intervaloMs: 250, formato: 'comentario' })).text();
    expect(saida).toContain('data: {}\n\n: keep-alive\n\n');
  });

  it('sem silêncio, nenhum ping', async () => {
    const saida = await new Response(comKeepAlive(lento([[0, 'data: 1\n\n'], [50, 'data: 2\n\n']]), { intervaloMs: 250, formato: 'comentario' })).text();
    expect(saida).toBe('data: 1\n\ndata: 2\n\n');
  });

  it('cliente fechou: cancela a leitura do motor e relata "cancelado"', async () => {
    let cancelouOMotor = false;
    let fim: FimDoStream | null = null;
    const motor = new ReadableStream<Uint8Array>({
      start(controle) {
        controle.enqueue(texto.encode('data: 1\n\n'));
      },
      cancel() {
        cancelouOMotor = true;
      },
    });
    const leitor = comKeepAlive(motor, { intervaloMs: 250, formato: 'comentario', aoTerminar: (f) => (fim = f) }).getReader();
    await leitor.read();
    await leitor.cancel('cliente fechou');
    expect(cancelouOMotor).toBe(true);
    expect(fim).toMatchObject({ motivo: 'cancelado' });
  });
});
