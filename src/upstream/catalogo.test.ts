import { describe, expect, it } from 'vitest';
import { catalogoDeProvedores, itemDoCatalogo } from './catalogo';

describe('catálogo de provedores', () => {
  it('lê o registro do motor: prefixo, tipo e modelos', () => {
    const cc = itemDoCatalogo('claude');
    expect(cc).toMatchObject({ prefixo: 'cc', tipo: 'oauth', metodos: [] });
    expect(cc?.aviso).toMatch(/banir/);
    expect(cc?.modelos.length).toBeGreaterThan(0);
    expect(itemDoCatalogo('openrouter')).toMatchObject({ tipo: 'apikey', metodos: ['chave'], repassaModelos: true });
    expect(itemDoCatalogo('ollama-local')).toMatchObject({ tipo: 'local', metodos: ['servidor-local'] });
    expect(itemDoCatalogo('opencode')).toMatchObject({ metodos: ['sem-credencial'] });
  });

  it('o que ainda não conecta pelo painel fica com o motivo, não some', () => {
    expect(itemDoCatalogo('bedrock')?.pendente).toMatch(/campos próprios/);
    expect(itemDoCatalogo('codex')?.pendente).toMatch(/OAuth/);
    expect(itemDoCatalogo('glm')?.metodos).toEqual(['chave']);
  });

  it('prefixos únicos (viram o id do provedor) e nada de mídia', () => {
    const itens = catalogoDeProvedores();
    expect(new Set(itens.map((i) => i.prefixo)).size).toBe(itens.length);
    expect(itens.find((i) => i.upstreamId === 'elevenlabs')).toBeUndefined();
  });
});
