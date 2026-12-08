import { describe, expect, it } from 'vitest';
import { condicaoVale, esquemaAcao, esquemaCondicao, regrasQueCasam, type ContextoDaRegra, type Regra } from './regras';

// Quarta-feira, 26/11/2026, 10:30 em Manaus (UTC-4) = 14:30 UTC.
const QUARTA_1030_MANAUS = Date.UTC(2026, 10, 26, 14, 30);

const ctx = (extra: Partial<ContextoDaRegra> = {}): ContextoDaRegra => ({
  userAgent: 'claude-cli/2.4.1 (external, cli)',
  modelo: 'claude-haiku-5-5',
  endpoint: '/v1/messages',
  tokensDeEntrada: 12_000,
  temImagem: false,
  temAudio: false,
  temVideo: false,
  temArquivo: false,
  chaveId: 'key.notebook',
  orcamentoGastoPct: 40,
  agora: QUARTA_1030_MANAUS,
  fuso: 'America/Manaus',
  ...extra,
});

describe('condicaoVale', () => {
  it('cliente contém / casa curinga', () => {
    expect(condicaoVale({ campo: 'client', op: 'contains', valor: 'CLAUDE-CLI' }, ctx())).toBe(true);
    expect(condicaoVale({ campo: 'client', op: 'matches', valor: 'cursor/*' }, ctx())).toBe(false);
  });

  it('modelo igual / curinga', () => {
    expect(condicaoVale({ campo: 'model', op: 'matches', valor: '*haiku*' }, ctx())).toBe(true);
    expect(condicaoVale({ campo: 'model', op: 'eq', valor: 'claude-opus-5-5' }, ctx())).toBe(false);
  });

  it('tokens de entrada maior/menor que', () => {
    expect(condicaoVale({ campo: 'input_tokens', op: 'gt', valor: 200_000 }, ctx({ tokensDeEntrada: 250_000 }))).toBe(true);
    expect(condicaoVale({ campo: 'input_tokens', op: 'lt', valor: 1_000 }, ctx())).toBe(false);
  });

  it('horário no fuso da instância, com dias da semana', () => {
    const comercial = { campo: 'time' as const, op: 'between' as const, valor: { de: '08:00', ate: '18:00', dias: [1, 2, 3, 4, 5] } };
    expect(condicaoVale(comercial, ctx())).toBe(true);
    // a mesma hora UTC em São Paulo (UTC-3) é 11:30: ainda comercial; às 22:00 de Manaus não é
    expect(condicaoVale(comercial, ctx({ agora: Date.UTC(2026, 10, 27, 2, 0) }))).toBe(false);
    // sábado
    expect(condicaoVale(comercial, ctx({ agora: Date.UTC(2026, 10, 28, 14, 30) }))).toBe(false);
  });

  it('faixa que vira a meia-noite', () => {
    const madrugada = { campo: 'time' as const, op: 'between' as const, valor: { de: '22:00', ate: '06:00', dias: [0, 1, 2, 3, 4, 5, 6] } };
    expect(condicaoVale(madrugada, ctx({ agora: Date.UTC(2026, 10, 27, 3, 0) }))).toBe(true); // 23:00 em Manaus
    expect(condicaoVale(madrugada, ctx())).toBe(false);
  });

  it('orçamento: chave sem orçamento mensal nunca casa', () => {
    expect(condicaoVale({ campo: 'key_budget', op: 'gt', valor: 90 }, ctx({ orcamentoGastoPct: 95 }))).toBe(true);
    expect(condicaoVale({ campo: 'key_budget', op: 'gt', valor: 90 }, ctx({ orcamentoGastoPct: null }))).toBe(false);
  });

  it('chave na lista', () => {
    expect(condicaoVale({ campo: 'key', op: 'in', valor: ['key.notebook'] }, ctx())).toBe(true);
  });
});

describe('regrasQueCasam', () => {
  const regra = (id: string, ativa: boolean, condicoes: Regra['condicoes']): Regra => ({ id, nome: id, ativa, condicoes, acao: { tipo: 'route', para: 'rapido-barato' } });

  it('só ativas, todas as condições, na ordem', () => {
    const regras = [
      regra('r1', true, [{ campo: 'client', op: 'contains', valor: 'claude-cli' }, { campo: 'model', op: 'matches', valor: '*haiku*' }]),
      regra('r2', false, [{ campo: 'model', op: 'matches', valor: '*' }]),
      regra('r3', true, [{ campo: 'client', op: 'contains', valor: 'claude-cli' }, { campo: 'has_images', op: 'is', valor: true }]),
      regra('r4', true, [{ campo: 'endpoint', op: 'eq', valor: '/v1/messages' }]),
    ];
    expect(regrasQueCasam(regras, ctx()).map((r) => r.id)).toEqual(['r1', 'r4']);
  });
});

describe('esquemas', () => {
  it('recusa hora inválida e ação desconhecida', () => {
    expect(esquemaCondicao.safeParse({ campo: 'time', op: 'between', valor: { de: '25:00', ate: '18:00' } }).success).toBe(false);
    expect(esquemaAcao.safeParse({ tipo: 'shadow', para: 'x' }).success).toBe(false);
  });

  it('filtro com padrões', () => {
    expect(esquemaAcao.parse({ tipo: 'filter', capacidades: ['vision'] })).toEqual({ tipo: 'filter', capacidades: ['vision'], contextoMinimo: null });
  });
});
