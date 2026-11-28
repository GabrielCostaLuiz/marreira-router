// As janelas de cota dos leitores do motor viram percentual usado + renovação, nos formatos que eles devolvem de fato.
import { describe, expect, it } from 'vitest';
import { normalizarJanelas, rotuloDaJanela } from './cotas';

describe('janelas de cota', () => {
  it('Claude (usado/total + restante), Google (só restante), GitHub (usado/total) e ilimitada', () => {
    expect(
      normalizarJanelas({
        'session (5h)': { used: 42, total: 100, remaining: 58, remainingPercentage: 58, resetAt: '2026-11-27T15:00:00.000Z', unlimited: false },
        'weekly (7d)': { used: 91.25, total: 100, remainingPercentage: 8.75, resetAt: '2026-12-01T00:00:00.000Z' },
        'gemini-3-pro': { remainingPercentage: 12.5, resetAt: 1_795_000_000 },
        chat: { used: 30, total: 300, unlimited: false },
        completions: { used: 0, total: 0, unlimited: true },
      }),
    ).toEqual([
      { rotulo: 'Janela de 5 h', usadoPct: 42, renovaEm: new Date('2026-11-27T15:00:00.000Z'), usado: 42, total: 100 },
      { rotulo: 'Semanal', usadoPct: 91.3, renovaEm: new Date('2026-12-01T00:00:00.000Z'), usado: 91.25, total: 100 },
      { rotulo: 'gemini-3-pro', usadoPct: 87.5, renovaEm: new Date(1_795_000_000_000), usado: null, total: null },
      { rotulo: 'chat', usadoPct: 10, renovaEm: null, usado: 30, total: 300 },
      { rotulo: 'completions', usadoPct: 0, renovaEm: null, usado: null, total: null },
    ]);
  });

  it('saldo em dólar e valor estranho ficam de fora; percentual fora de 0-100 é contido', () => {
    expect(normalizarJanelas({ 'Balance ($)': { used: 3.5 }, 'Spend (30d)': { total: 0, used: 2 }, x: { remainingPercentage: -20, resetAt: 'não é data' } })).toEqual([
      { rotulo: 'x', usadoPct: 100, renovaEm: null, usado: null, total: null },
    ]);
  });

  it('créditos do ElevenLabs: usado e limite em números, renovação em segundos', () => {
    expect(normalizarJanelas({ Créditos: { used: 12_300, total: 100_000, resetAt: 1_795_000_000 } })).toEqual([
      { rotulo: 'Créditos', usadoPct: 12.3, renovaEm: new Date(1_795_000_000_000), usado: 12_300, total: 100_000 },
    ]);
  });

  it('rótulos comuns em pt-BR, o resto como o provedor chama', () => {
    expect(['session', 'Session (5h)', 'weekly', 'Weekly (7d)', 'Premium'].map(rotuloDaJanela)).toEqual(['Janela de 5 h', 'Janela de 5 h', 'Semanal', 'Semanal', 'Premium']);
  });
});
