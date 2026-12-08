import { describe, expect, it } from 'vitest';
import { FAIXAS_DE_LATENCIA, LIMITES_DE_LATENCIA_MS, faixaDe, histogramaVazio, percentilDoHistograma, somarHistogramas, totalDoHistograma } from './histograma';

const comPedidos = (porFaixa: Record<number, number>) => histogramaVazio().map((_, i) => porFaixa[i] ?? 0);

describe('faixaDe', () => {
  it('o limite pertence à faixa de cima, e cada faixa tem o seu número', () => {
    expect(faixaDe(0)).toBe(0);
    expect(faixaDe(49)).toBe(0);
    expect(faixaDe(50)).toBe(1);
    expect(faixaDe(99.9)).toBe(1);
    expect(faixaDe(100)).toBe(2);
    expect(faixaDe(159_999)).toBe(12);
    expect(faixaDe(160_000)).toBe(13);
    expect(faixaDe(10 ** 9)).toBe(FAIXAS_DE_LATENCIA - 1);
  });

  it('latência inválida cai na primeira faixa, nunca fora do vetor', () => {
    for (const ms of [-5, Number.NaN, Number.NEGATIVE_INFINITY]) expect(faixaDe(ms)).toBe(0);
  });

  it('concorda com o width_bucket do preenchimento da migração (mesmos limites, mesma faixa)', () => {
    // width_bucket(x, limites) = quantos limites x já alcançou: a mesma conta, por isso o vetor tem um a mais que os limites.
    for (const ms of [0, 10, 50, 120, 799, 800, 1500, 9999, 10_000, 79_999, 160_000, 900_000]) {
      expect(faixaDe(ms)).toBe(LIMITES_DE_LATENCIA_MS.filter((l) => ms >= l).length);
    }
  });
});

describe('somarHistogramas', () => {
  it('soma faixa a faixa e aceita lista curta ou nula (linha antiga)', () => {
    const soma = somarHistogramas(comPedidos({ 0: 1, 5: 2 }), comPedidos({ 5: 3, 13: 1 }));
    expect(soma).toEqual(comPedidos({ 0: 1, 5: 5, 13: 1 }));
    expect(somarHistogramas([1, 1], null)).toEqual(comPedidos({ 0: 1, 1: 1 }));
    expect(somarHistogramas(null, undefined)).toEqual(histogramaVazio());
    expect(totalDoHistograma(soma)).toBe(7);
  });
});

describe('percentilDoHistograma', () => {
  it('sem pedido nenhum é null, não zero', () => {
    expect(percentilDoHistograma(histogramaVazio(), 0.95)).toBeNull();
    expect(percentilDoHistograma(null, 0.95)).toBeNull();
  });

  it('interpola dentro da faixa onde o percentil cai', () => {
    // 100 pedidos na faixa de 400 a 800 ms: o p50 está no meio dela, o p95 perto do fim.
    const hist = comPedidos({ 4: 100 });
    expect(percentilDoHistograma(hist, 0.5)).toBeCloseTo(600, 5);
    expect(percentilDoHistograma(hist, 0.95)).toBeCloseTo(780, 5);
    expect(percentilDoHistograma(hist, 1)).toBeCloseTo(800, 5);
  });

  it('atravessa as faixas pela contagem acumulada', () => {
    // 90 rápidos (< 50 ms) e 10 lentos (3 a 6 s): o p95 cai na metade da faixa lenta, o p50 na rápida.
    const hist = comPedidos({ 0: 90, 7: 10 });
    expect(percentilDoHistograma(hist, 0.5)!).toBeLessThan(50);
    expect(percentilDoHistograma(hist, 0.95)).toBeCloseTo(3000 + 0.5 * 3000, 5);
  });

  it('na faixa aberta (160 s ou mais) vale o limite de baixo', () => {
    expect(percentilDoHistograma(comPedidos({ 13: 4 }), 0.95)).toBe(160_000);
  });

  it('p fora de 0 a 1 é preso nas pontas', () => {
    const hist = comPedidos({ 2: 10 });
    expect(percentilDoHistograma(hist, 7)).toBe(percentilDoHistograma(hist, 1));
    expect(percentilDoHistograma(hist, -1)).toBe(percentilDoHistograma(hist, 0));
  });
});
