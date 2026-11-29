import { describe, expect, it } from 'vitest';
import { estimarTokensAnthropic } from './contar-tokens';
import { medirCorpo, tokensEstimados, TOKENS_POR_MIDIA } from './tamanho';

const B64 = 'iVBORw0KGgo'.repeat(60_000); // ~660 KB, um print de tela
const tokens = (corpo: unknown) => tokensEstimados(medirCorpo(corpo));

describe('mídia em base64 não é texto', () => {
  const casos: Record<string, unknown> = {
    'Anthropic (image)': { type: 'image', source: { type: 'base64', media_type: 'image/png', data: B64 } },
    'Anthropic (document)': { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: B64 } },
    'OpenAI (image_url)': { type: 'image_url', image_url: { url: `data:image/png;base64,${B64}` } },
    'OpenAI (input_audio)': { type: 'input_audio', input_audio: { data: B64, format: 'wav' } },
    'OpenAI (file)': { type: 'file', file: { filename: 'a.pdf', file_data: `data:application/pdf;base64,${B64}` } },
    'Responses (input_image)': { type: 'input_image', image_url: `data:image/png;base64,${B64}` },
    'Responses (input_file)': { type: 'input_file', filename: 'a.pdf', file_data: B64 },
    'Gemini (inlineData)': { inlineData: { mimeType: 'image/png', data: B64 } },
    'Gemini (inline_data)': { inline_data: { mime_type: 'image/png', data: B64 } },
  };
  for (const [nome, parte] of Object.entries(casos)) {
    it(nome, () => {
      expect(medirCorpo({ messages: [{ role: 'user', content: [{ type: 'text', text: 'olha' }, parte] }] }).midias).toBe(1);
      const n = tokens({ messages: [{ role: 'user', content: [parte] }] });
      expect(n).toBeGreaterThanOrEqual(TOKENS_POR_MIDIA);
      expect(n).toBeLessThan(TOKENS_POR_MIDIA + 100);
    });
  }

  it('dentro de resultado de ferramenta também', () => {
    expect(tokens({ messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: [casos['Anthropic (image)']] }] }] })).toBeLessThan(TOKENS_POR_MIDIA + 100);
  });

  it('imagem por endereço custa como imagem, e o raciocínio cifrado não conta como texto', () => {
    expect(medirCorpo({ type: 'image_url', image_url: { url: 'https://exemplo.com/a.png' } }).midias).toBe(1);
    expect(tokens({ input: [{ type: 'reasoning', encrypted_content: B64 }] })).toBeLessThan(50);
    expect(tokens({ messages: [{ role: 'assistant', content: [{ type: 'thinking', thinking: 'oi', signature: B64 }] }] })).toBeLessThan(50);
  });
});

describe('texto conta', () => {
  it('um caractere a mais é um caractere a mais', () => {
    const n = (content: string) => medirCorpo({ messages: [{ role: 'user', content }] }).caracteres;
    expect(n('abcdef')).toBe(n('abc') + 3);
  });

  it('~4 caracteres por token, com os nomes dos campos', () => {
    expect(tokens({ a: 'x'.repeat(400) })).toBe(101);
    expect(tokens({ messages: [{ role: 'user', content: 'x'.repeat(40_000) }] })).toBeGreaterThanOrEqual(10_000);
    expect(tokens(null)).toBe(0);
  });

  it('texto num campo chamado `data` (documento em texto, argumento de ferramenta) não some da conta', () => {
    const prosa = 'linha de texto comum, com espaço. '.repeat(1_000);
    expect(tokens({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: prosa } })).toBeGreaterThan(8_000);
    expect(tokens({ type: 'tool_use', name: 'gravar', input: { data: prosa } })).toBeGreaterThan(8_000);
    expect(tokens({ url: 'https://exemplo.com/pagina?a=1' })).toBeGreaterThan(5);
  });
});

describe('/v1/messages/count_tokens', () => {
  it('imagem conta como imagem', () => {
    const n = estimarTokensAnthropic({ system: 'x'.repeat(400), messages: [{ role: 'user', content: [{ type: 'text', text: 'olha' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: B64 } }] }] });
    expect(n).toBeGreaterThan(TOKENS_POR_MIDIA);
    expect(n).toBeLessThan(TOKENS_POR_MIDIA + 200);
  });
});
