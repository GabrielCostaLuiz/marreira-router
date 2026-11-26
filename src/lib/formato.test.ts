import { describe, expect, it } from 'vitest';
import { daqui, dinheiro, duracao, ha, ms, noFuso, tokens } from './formato';

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

describe('duracao', () => {
  it('nunca escreve 60 min nem 24 h (arredonda o total antes de dividir)', () => {
    expect(duracao(24 * HORA - 10_000)).toBe('1 dia');
    expect(duracao(23 * HORA + 59.7 * MIN)).toBe('1 dia');
    expect(duracao(23 * HORA + 59.4 * MIN)).toBe('23 h 59 min');
    expect(duracao(2 * DIA - 10 * MIN)).toBe('2 dias');
    expect(duracao(59.6 * MIN)).toBe('1 h');
  });
  it('faixas: menos de 1 min, minutos, horas, dias com horas até 4 dias, só dias depois', () => {
    expect(duracao(20_000)).toBe('menos de 1 min');
    expect(duracao(12 * MIN)).toBe('12 min');
    expect(duracao(3 * HORA + 5 * MIN)).toBe('3 h 5 min');
    expect(duracao(DIA + 4 * HORA)).toBe('1 dia 4 h');
    expect(duracao(90 * DIA - 5_000)).toBe('90 dias');
  });
});

describe('relativos', () => {
  it('há / em, com o agora de quem chama', () => {
    const agora = Date.UTC(2026, 10, 26, 12);
    expect(ha(agora - 10_000, agora)).toBe('agora');
    expect(ha(agora - 2 * HORA, agora)).toBe('há 2 h');
    expect(ha(null, agora)).toBe('nunca');
    expect(daqui(agora + 30 * MIN, agora)).toBe('em 30 min');
    expect(daqui(agora - MIN, agora)).toBe('já passou');
  });
});

describe('números', () => {
  it('tokens e dinheiro em pt-BR', () => {
    expect(tokens(950)).toBe('950');
    expect(tokens(12_000)).toBe('12 mil');
    expect(tokens(1_500_000)).toBe('1,5 mi');
    const s = (t: string) => t.replace(/\s/g, ' ');
    expect(s(dinheiro(20))).toBe('US$ 20,00');
    expect(s(dinheiro(0.0012))).toBe('US$ 0,0012');
  });
});

describe('noFuso', () => {
  it('hora no fuso da instância, não no do servidor', () => {
    const t = Date.UTC(2026, 10, 26, 14, 30);
    expect(noFuso('America/Manaus').hm(t)).toBe('10:30');
    expect(noFuso('UTC').hm(t)).toBe('14:30');
  });
});

describe('ms', () => {
  it('milissegundo inteiro, segundos com uma casa, zero sem medida', () => {
    expect(ms(26.75)).toBe('27 ms');
    expect(ms(4.5)).toBe('5 ms');
    expect(ms(999.6)).toBe('1,0 s');
    expect(ms(3100)).toBe('3,1 s');
    expect(ms(0)).toBe('—');
    expect(ms(null)).toBe('—');
  });
});
