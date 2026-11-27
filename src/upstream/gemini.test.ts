// Forma Gemini da resposta: o envelope `response` do Antigravity sai, `[DONE]` e comentário somem, e sem stream os
// pedaços viram uma resposta só (texto com texto, pensamento com pensamento, chamada de função inteira).
import { describe, expect, it } from 'vitest';
import { lerCaminhoGemini } from '@/server/proxy/gemini';
import { desembrulharSseGemini, juntarPedacosGemini, juntarSseGemini } from './gemini';

const sse = (...trechos: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const t of trechos) c.enqueue(new TextEncoder().encode(t));
      c.close();
    },
  });
const pedaco = (parts: object[], extra: object = {}) => ({ response: { candidates: [{ content: { role: 'model', parts }, ...extra }] } });

describe('resposta no formato Gemini', () => {
  it('stream: tira o envelope, descarta [DONE] e comentário, e não corta evento partido entre pedaços', async () => {
    const um = `data: ${JSON.stringify(pedaco([{ text: 'Olá' }]))}\n\n`;
    const corpo = desembrulharSseGemini(sse(': ping\n\n', um.slice(0, 20), um.slice(20), `data: ${JSON.stringify(pedaco([{ text: ' mundo' }]))}\n\ndata: [DONE]\n\n`));
    const texto = await new Response(corpo).text();
    expect(texto.split('\n\n').filter(Boolean)).toEqual([
      `data: ${JSON.stringify(pedaco([{ text: 'Olá' }]).response)}`,
      `data: ${JSON.stringify(pedaco([{ text: ' mundo' }]).response)}`,
    ]);
  });

  it('sem stream: junta texto com texto, mantém pensamento e chamada de função separados, fica com o último uso', () => {
    const r = juntarPedacosGemini([
      { candidates: [{ content: { parts: [{ text: 'pensando', thought: true }] } }], modelVersion: 'm1', responseId: 'r1' },
      { candidates: [{ content: { parts: [{ text: ' mais', thought: true }, { text: 'Olá' }] } }] },
      { candidates: [{ content: { parts: [{ text: ' mundo' }, { functionCall: { name: 'f', args: { a: 1 } } }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 9 } },
    ]);
    expect(r).toEqual({
      candidates: [{ content: { role: 'model', parts: [{ text: 'pensando mais', thought: true }, { text: 'Olá mundo' }, { functionCall: { name: 'f', args: { a: 1 } } }] }, finishReason: 'STOP', index: 0 }],
      usageMetadata: { totalTokenCount: 9 },
      modelVersion: 'm1',
      responseId: 'r1',
    });
  });

  it('sem stream, lendo o SSE inteiro (último evento sem a linha em branco final)', async () => {
    const r = await juntarSseGemini(sse(`data: ${JSON.stringify(pedaco([{ text: 'a' }]))}\n\ndata: ${JSON.stringify(pedaco([{ text: 'b' }], { finishReason: 'MAX_TOKENS' }))}`));
    expect(r.candidates?.[0]).toMatchObject({ content: { parts: [{ text: 'ab' }] }, finishReason: 'MAX_TOKENS' });
  });

  it('caminho: modelo com barra, codificado ou não, e o método depois do último dois-pontos', () => {
    expect(lerCaminhoGemini(['cc', 'claude-opus-5-5:generateContent'])).toEqual({ modelo: 'cc/claude-opus-5-5', metodo: 'generateContent' });
    expect(lerCaminhoGemini(['cc%2Fclaude:streamGenerateContent'])).toEqual({ modelo: 'cc/claude', metodo: 'streamGenerateContent' });
    expect(lerCaminhoGemini(['gemini-2.5-pro'])).toBeNull();
  });
});
