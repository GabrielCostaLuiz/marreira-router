// Fala do Gemini (patch 011): o modelo vai no nome (`modelo/voz`), o 3.8 recebe o texto puro e devolve WAV pronto, os
// preview recebem `Say:` e devolvem PCM cru. Resposta de mentira: nenhuma chamada real.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chamarMidia } from './midia';

type Pedido = { url: string; texto: string; voz: string };

/** Troca o `fetch` por um Gemini de mentira que devolve `audio`; a lista recebe o que o motor mandou. */
function geminiDeMentira(audio: Buffer): Pedido[] {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const corpo = JSON.parse(String(init?.body));
    pedidos.push({ url, texto: corpo.contents[0].parts[0].text, voz: corpo.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName });
    return Response.json({ candidates: [{ content: { parts: [{ inlineData: { data: audio.toString('base64') } }] } }] });
  });
  return pedidos;
}

async function falar(modelo: string): Promise<Buffer> {
  const r = await chamarMidia({ servico: 'fala', upstreamId: 'gemini', modelo, corpo: { input: 'Oi, tudo certo?' }, credenciais: { apiKey: 'chave-da-conta' }, aoRenovar: () => undefined });
  expect(r.success).toBe(true);
  return Buffer.from((await r.response?.arrayBuffer()) ?? new ArrayBuffer(0));
}

/** WAV mínimo, como o 3.8 devolve: cabeçalho RIFF e alguns bytes de som. */
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(32), Buffer.from([1, 2, 3, 4])]);
const PCM = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fala do Gemini', () => {
  it('3.8: texto puro, voz do nome do modelo e o WAV passa sem segundo cabeçalho', async () => {
    const pedidos = geminiDeMentira(WAV);
    const audio = await falar('gemini-3.8-flash-tts/Cruz');
    expect(audio.equals(WAV)).toBe(true);
    expect(pedidos[0]).toMatchObject({ texto: 'Oi, tudo certo?', voz: 'Cruz' });
    expect(pedidos[0]?.url).toContain('/gemini-3.8-flash-tts:generateContent');
  });

  it('3.8 lite também é reconhecido como modelo, não como voz', async () => {
    const pedidos = geminiDeMentira(WAV);
    await falar('gemini-3.8-flash-lite-tts/Cruz');
    expect(pedidos[0]?.url).toContain('/gemini-3.8-flash-lite-tts:generateContent');
    expect(pedidos[0]?.voz).toBe('Cruz');
  });

  it('pedido só com a voz usa o 3.8', async () => {
    const pedidos = geminiDeMentira(WAV);
    await falar('Cruz');
    expect(pedidos[0]?.url).toContain('/gemini-3.8-flash-tts:generateContent');
  });

  it('preview: continua com `Say:` e o PCM cru vira WAV', async () => {
    const pedidos = geminiDeMentira(PCM);
    const audio = await falar('gemini-3.1-flash-tts-preview/Kore');
    expect(pedidos[0]?.texto).toBe('Say: Oi, tudo certo?');
    expect(audio.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(audio.subarray(44).equals(PCM)).toBe(true);
  });
});
