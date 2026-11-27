import { describe, expect, it } from 'vitest';
import { catalogoDeProvedores, familiaDoModelo, itemDoCatalogo, referenciaDoModelo } from './catalogo';

describe('catálogo de provedores', () => {
  it('lê o registro do motor: prefixo, tipo e modelos', () => {
    const cc = itemDoCatalogo('claude');
    expect(cc).toMatchObject({ prefixo: 'cc', tipo: 'oauth', metodos: ['oauth'], pendente: null });
    expect(cc?.aviso).toMatch(/banir/);
    expect(cc?.modelos.length).toBeGreaterThan(0);
    expect(itemDoCatalogo('openrouter')).toMatchObject({ tipo: 'apikey', metodos: ['chave'], repassaModelos: true });
    expect(itemDoCatalogo('ollama-local')).toMatchObject({ tipo: 'local', metodos: ['servidor-local'] });
    expect(itemDoCatalogo('opencode')).toMatchObject({ metodos: ['sem-credencial'] });
  });

  it('o que ainda não conecta pelo painel fica com o motivo, não some', () => {
    expect(itemDoCatalogo('bedrock')?.pendente).toMatch(/campos próprios/);
    // login pela conta: navegador (Codex, Antigravity) e código de dispositivo (GitHub, Kiro)
    for (const id of ['codex', 'antigravity', 'gemini-cli', 'github', 'kiro']) expect(itemDoCatalogo(id)?.metodos, id).toContain('oauth');
    // fluxo próprio do 9router (servidor local, chave RSA): ainda não, com o motivo
    expect(itemDoCatalogo('zed')?.metodos).toEqual([]);
    expect(itemDoCatalogo('zed')?.pendente).toMatch(/fluxo próprio/);
    expect(itemDoCatalogo('glm')?.metodos).toEqual(['oauth', 'chave']); // chave de API ou login da z.ai
  });

  it('prefixos únicos (viram o id do provedor); de mídia, só os conferidos (hoje o ElevenLabs)', () => {
    const itens = catalogoDeProvedores();
    expect(new Set(itens.map((i) => i.prefixo)).size).toBe(itens.length);
    expect(itens.filter((i) => i.soMidia).map((i) => i.upstreamId)).toEqual(['elevenlabs']);
  });
});

describe('referência de modelo para o catálogo', () => {
  it('preço, contexto e capacidades vêm das tabelas do motor', () => {
    expect(referenciaDoModelo('cc', 'claude-opus-4-6')).toEqual({ precoEntrada: 5, precoSaida: 25, contexto: 1_000_000, capacidades: ['tools', 'vision', 'reasoning'] });
  });
  it('modelo sem preço conhecido não entra (custo "sem preço", nunca zero inventado)', () => {
    expect(referenciaDoModelo('cc', 'modelo-que-nao-existe-xyz')).toBeNull();
  });
  it('família pelo começo do id', () => {
    expect(familiaDoModelo('claude-opus-5-5')).toBe('claude');
    expect(familiaDoModelo('gpt-5.5-codex')).toBe('gpt');
    expect(familiaDoModelo('deepseek/deepseek-chat')).toBe('deepseek');
    expect(familiaDoModelo('5-qualquer')).toBe('outros');
  });
});
