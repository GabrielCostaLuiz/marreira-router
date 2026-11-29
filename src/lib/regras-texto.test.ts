import { describe, expect, it } from 'vitest';
import { OPERADORES_DO_CAMPO, textoDeRegraDe } from './regras-texto';

const { OPERADORES, valorDaAcao, valorDaCondicao } = textoDeRegraDe('pt-BR');

describe('regra em português', () => {
  it('valor de cada tipo de condição', () => {
    expect(valorDaCondicao({ campo: 'input_tokens', op: 'gt', valor: 150_000 })).toBe('150 mil');
    expect(valorDaCondicao({ campo: 'has_images', op: 'is', valor: false })).toBe('não');
    expect(valorDaCondicao({ campo: 'time', op: 'between', valor: { de: '22:00', ate: '06:00', dias: [0, 1, 2, 3, 4, 5, 6] } })).toBe('22:00–06:00');
    expect(valorDaCondicao({ campo: 'time', op: 'between', valor: { de: '09:00', ate: '18:00', dias: [5, 1] } })).toBe('09:00–18:00 (seg, sex)');
    expect(valorDaCondicao({ campo: 'key', op: 'in', valor: ['k1', 'k9'] }, new Map([['k1', 'notebook']]))).toBe('notebook, chave removida');
    expect(valorDaCondicao({ campo: 'key_budget', op: 'gt', valor: 80 })).toBe('80%');
  });
  it('valor de cada ação', () => {
    expect(valorDaAcao({ tipo: 'route', para: 'dev-pesado' })).toBe('dev-pesado');
    expect(valorDaAcao({ tipo: 'filter', capacidades: ['vision'], contextoMinimo: 'pedido' })).toBe('visão e contexto que caiba o pedido');
    expect(valorDaAcao({ tipo: 'filter', capacidades: [], contextoMinimo: 200_000 })).toBe('contexto ≥ 200 mil');
    expect(valorDaAcao({ tipo: 'prefer', seletor: ['principal', 'tag:time'] })).toBe('principal, tag:time');
  });
  it('todo operador oferecido tem rótulo', () => {
    for (const ops of Object.values(OPERADORES_DO_CAMPO)) for (const o of ops) expect(OPERADORES[o], o).toBeTruthy();
  });
});

describe('regra em inglês', () => {
  const en = textoDeRegraDe('en');
  it('valor da condição e da ação', () => {
    expect(en.valorDaCondicao({ campo: 'input_tokens', op: 'gt', valor: 150_000 })).toBe('150K');
    expect(en.valorDaCondicao({ campo: 'time', op: 'between', valor: { de: '09:00', ate: '18:00', dias: [5, 1] } })).toBe('09:00–18:00 (Mon, Fri)');
    expect(en.valorDaAcao({ tipo: 'filter', capacidades: ['vision'], contextoMinimo: 'pedido' })).toBe('vision and context that fits the request');
    expect(en.valorDaAcao({ tipo: 'filter', capacidades: [], contextoMinimo: null })).toBe('nothing');
  });
});
