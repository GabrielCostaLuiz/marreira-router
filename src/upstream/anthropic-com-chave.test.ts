// Chave de API da Anthropic não se passa por Claude Code (patch 010). Medido em 01/12/2026 com uma chave com crédito:
// 200 sem sinal de Claude Code, 400 "credit balance is too low" com o cabeçalho beta `claude-code-20250219` e também
// com a frase "You are Claude Code…" no sistema, cada um sozinho. Quem entra por login de assinatura (`claude`) precisa
// dos dois, então esse lado não muda. Também guarda o patch num sync.
import { describe, expect, it } from 'vitest';
import { getExecutor } from 'open-sse/executors/index.js';
import { translateRequest } from 'open-sse/translator/index.js';

const FRASE = "You are Claude Code, Anthropic's official CLI for Claude.";
const MODELO = 'claude-sonnet-5-5';
const URL_DA_CONVERSA = 'https://api.anthropic.com/v1/messages';

const pedido = (extra: Record<string, unknown> = {}) => ({ model: MODELO, max_tokens: 1, messages: [{ role: 'user', content: 'ping' }], ...extra });
type Corpo = { system?: Array<{ type: string; text: string }> };
const traduzir = (origem: string, corpo: Record<string, unknown>, provedor: string) =>
  translateRequest(origem, 'claude', MODELO, corpo, false, { apiKey: 'chave' }, provedor, null) as Corpo;

describe('frase do Claude Code no sistema', () => {
  it('chave de API (anthropic): o pedido OpenAI não leva a frase, e sem sistema do cliente nem leva `system`', () => {
    expect(traduzir('openai', pedido(), 'anthropic').system).toBeUndefined();
  });

  it('o sistema do próprio cliente fica, sem a frase na frente', () => {
    const corpo = pedido({ messages: [{ role: 'system', content: 'Responda curto.' }, { role: 'user', content: 'ping' }] });
    const { system } = traduzir('openai', corpo, 'anthropic');
    expect(system?.map((b) => b.text)).toEqual(['Responda curto.']);
  });

  it('login de assinatura (claude): segue com a frase na frente, que a Anthropic exige nele', () => {
    expect(traduzir('openai', pedido(), 'claude').system?.[0]?.text).toBe(FRASE);
  });

  it('cliente que já fala Claude (Claude Code de verdade) mantém o sistema que mandou, frase inclusive', () => {
    const corpo = pedido({ system: [{ type: 'text', text: FRASE }, { type: 'text', text: 'Regras do projeto.' }] });
    expect(traduzir('claude', corpo, 'anthropic').system?.map((b) => b.text)).toEqual([FRASE, 'Regras do projeto.']);
  });
});

describe('cabeçalho beta', () => {
  const cabecalhos = (provedor: string, credenciais: Record<string, unknown>) => getExecutor(provedor).buildHeaders(credenciais as never, false, URL_DA_CONVERSA, MODELO) as Record<string, string>;
  const beta = (h: Record<string, string>) => h['Anthropic-Beta'] ?? h['anthropic-beta'] ?? '';

  it('chave de API (anthropic): sem `claude-code-20250219`, só o que o pensamento intercalado pede', () => {
    const h = cabecalhos('anthropic', { apiKey: 'sk-ant-chave' });
    expect(beta(h)).toBe('interleaved-thinking-2025-05-14');
    expect(h['x-api-key']).toBe('sk-ant-chave');
    expect(h['anthropic-version']).toBe('2023-06-01');
  });

  it('o beta que o PRÓPRIO cliente manda segue (o roteador só deixa de acrescentar o dele)', () => {
    const h = cabecalhos('anthropic', { apiKey: 'sk-ant-chave', rawHeaders: { 'anthropic-beta': 'claude-code-20250219,prompt-caching-scope-2026-01-05' } });
    expect(beta(h).split(',')).toEqual(expect.arrayContaining(['interleaved-thinking-2025-05-14', 'claude-code-20250219', 'prompt-caching-scope-2026-01-05']));
  });

  it('login de assinatura (claude): segue com o beta do Claude Code', () => {
    expect(beta(cabecalhos('claude', { accessToken: 'sk-ant-oat-x' }))).toContain('claude-code-20250219');
  });
});
