import { describe, expect, it } from 'vitest';
import { casaCuringa, interpretarModelo, seletorAceita } from './pedido';
import type { Conta } from './tipos';

const foto = {
  combos: [{ id: 'dev-pesado', ativo: true, estagios: [] }],
  modelosVirtuais: [{ id: 'mr/opus', modelo: 'claude-opus-5-5', alvos: [{ type: 'pool' as const, id: 'claude-max' }] }],
  provedores: [{ id: 'cc' }, { id: 'cx' }] as never,
};

describe('interpretarModelo', () => {
  it('provedor explícito', () => {
    expect(interpretarModelo('cc/claude-opus-5-5', foto)).toMatchObject({ tipo: 'provedor', provedorId: 'cc', modelo: 'claude-opus-5-5', seletor: [] });
  });

  it('seletor de uma conta, de várias e por etiqueta/exclusão', () => {
    expect(interpretarModelo('cc/claude-opus-5-5@principal', foto).seletor).toEqual(['principal']);
    expect(interpretarModelo('cc/claude-opus-5-5@{principal, time-b}', foto).seletor).toEqual(['principal', 'time-b']);
    expect(interpretarModelo('claude-opus-5-5@tag:time', foto)).toMatchObject({ tipo: 'auto', seletor: ['tag:time'] });
    expect(interpretarModelo('claude-opus-5-5@!pessoal', foto).seletor).toEqual(['!pessoal']);
  });

  it('o @ que faz parte do nome do modelo não é seletor (Cloudflare)', () => {
    const comCf = { ...foto, provedores: [{ id: 'cf' }] as never };
    expect(interpretarModelo('cf/@cf/black-forest-labs/flux-1-schnell', comCf)).toMatchObject({ tipo: 'provedor', provedorId: 'cf', modelo: '@cf/black-forest-labs/flux-1-schnell', seletor: [] });
    expect(interpretarModelo('cf/@cf/black-forest-labs/flux-1-schnell@principal', comCf)).toMatchObject({ modelo: '@cf/black-forest-labs/flux-1-schnell', seletor: ['principal'] });
    expect(interpretarModelo('@cf/meta/llama-3.1', comCf)).toMatchObject({ tipo: 'auto', modelo: '@cf/meta/llama-3.1', seletor: [] });
  });

  it('combo pelo nome ou com prefixo combo:', () => {
    expect(interpretarModelo('dev-pesado', foto)).toMatchObject({ tipo: 'combo', modelo: 'dev-pesado' });
    expect(interpretarModelo('combo:dev-pesado', foto)).toMatchObject({ tipo: 'combo', modelo: 'dev-pesado' });
  });

  it('modelo virtual', () => {
    expect(interpretarModelo('mr/opus', foto)).toMatchObject({ tipo: 'virtual', modelo: 'mr/opus' });
  });

  it('prefixo que não é provedor vira parte do nome do modelo (automático)', () => {
    expect(interpretarModelo('meta-llama/llama-4', foto)).toMatchObject({ tipo: 'auto', modelo: 'meta-llama/llama-4' });
  });

  it('tira o marcador de contexto do Claude Code ([1m]) antes de rotear', () => {
    expect(interpretarModelo('cc/claude-sonnet-5-5[1m]', foto)).toMatchObject({ tipo: 'provedor', modelo: 'claude-sonnet-5-5', marcadorDeContexto: '1m' });
    expect(interpretarModelo('claude-sonnet-5-5[1m]@principal', foto)).toMatchObject({ modelo: 'claude-sonnet-5-5', seletor: ['principal'] });
  });
});

describe('seletorAceita', () => {
  const conta: Conta = {
    id: 'c1', provedorId: 'cc', alias: 'principal', rotulo: 'Principal', tags: ['time', 'pesado'], prioridade: 1, peso: 50,
    status: 'ok', cooldownAte: null, ultimoErro: null, circuito: 'closed', cotas: [], esperasPorModelo: {}, maxSimultaneas: 0, emCurso: 0,
  };

  it.each([
    [[], true],
    [['principal'], true],
    [['cc@principal'], true],
    [['c1'], true],
    [['tag:time'], true],
    [['outra'], false],
    [['tag:pessoal'], false],
    [['!principal'], false],
    [['!outra'], true],
    [['principal', '!tag:pesado'], false],
    [['outra', 'principal'], true],
  ])('%j → %s', (seletor, esperado) => {
    expect(seletorAceita(conta, seletor)).toBe(esperado);
  });
});

describe('casaCuringa', () => {
  it.each([
    ['gpt-*', 'gpt-5.5', true],
    ['gpt-*', 'claude-opus', false],
    ['*haiku*', 'claude-haiku-5-5', true],
    ['claude-opus-5-5', 'CLAUDE-OPUS-5-5', true],
    ['glm-5.1', 'glm-5x1', false],
  ])('%s × %s → %s', (padrao, valor, esperado) => {
    expect(casaCuringa(padrao, valor)).toBe(esperado);
  });
});
