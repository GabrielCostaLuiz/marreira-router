import { describe, expect, it } from 'vitest';
import { gerarChaveDeApi, pareceChaveDeApi, PREFIXO_DA_CHAVE } from './chaves-de-api';

describe('gerarChaveDeApi', () => {
  it('gera no formato mr_live_ + 32 base62, com prefixo e finais para o painel', () => {
    const { valor, prefixo, ultimos4 } = gerarChaveDeApi();
    expect(valor).toMatch(/^mr_live_[0-9A-Za-z]{32}$/);
    expect(prefixo).toBe(valor.slice(0, PREFIXO_DA_CHAVE.length + 3));
    expect(ultimos4).toBe(valor.slice(-4));
    expect(pareceChaveDeApi(valor)).toBe(true);
  });

  it('não repete em 2000 chaves e usa o alfabeto inteiro', () => {
    const valores = Array.from({ length: 2000 }, () => gerarChaveDeApi().valor);
    expect(new Set(valores).size).toBe(2000);
    const caracteres = new Set(valores.join('').slice(0));
    expect(caracteres.size).toBeGreaterThanOrEqual(62);
  });
});

describe('pareceChaveDeApi', () => {
  it.each([null, undefined, '', 'sk-abc', 'mr_live_curta', `mr_live_${'a'.repeat(31)}!`, `mr_test_${'a'.repeat(32)}`])('recusa %s', (valor) => {
    expect(pareceChaveDeApi(valor)).toBe(false);
  });
});
