import { describe, expect, it } from 'vitest';
import { formatoDe } from './formato';

const { daqui, dinheiro, duracao, ha, ms, noFuso, tokens } = formatoDe('pt-BR');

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

describe('formatoDe: o mesmo valor em cada idioma', () => {
  const pt = formatoDe('pt-BR');
  const en = formatoDe('en');
  const s = (t: string) => t.replace(/\s/g, ' ');

  it('números, abreviados e dinheiro seguem o idioma', () => {
    expect([pt.num(1234567), en.num(1234567)]).toEqual(['1.234.567', '1,234,567']);
    expect([pt.tokens(1500), en.tokens(1500)]).toEqual(['1,5 mil', '1.5K']);
    expect([pt.tokens(2_000_000), en.tokens(2_000_000)]).toEqual(['2 mi', '2M']);
    expect([s(pt.dinheiro(20)), s(en.dinheiro(20))]).toEqual(['US$ 20,00', '$20.00']);
    expect([pt.pct(12.34, 1), en.pct(12.34, 1)]).toEqual(['12,3%', '12.3%']);
    expect([pt.ms(3100), en.ms(3100)]).toEqual(['3,1 s', '3.1 s']);
    expect([pt.plural(1, 'conta', 'contas'), en.plural(2, 'account', 'accounts')]).toEqual(['1 conta', '2 accounts']);
  });

  it('duração e tempo relativo têm as palavras do idioma', () => {
    const MIN = 60_000;
    expect([pt.duracao(30_000), en.duracao(30_000)]).toEqual(['menos de 1 min', 'less than 1 min']);
    expect([pt.duracao(185 * MIN), en.duracao(185 * MIN)]).toEqual(['3 h 5 min', '3 h 5 min']);
    expect([pt.duracao(25 * 60 * MIN), en.duracao(25 * 60 * MIN)]).toEqual(['1 dia 1 h', '1 day 1 h']);
    expect([pt.duracao(90 * 24 * 60 * MIN), en.duracao(90 * 24 * 60 * MIN)]).toEqual(['90 dias', '90 days']);
    expect([pt.ha(0, 5 * MIN), en.ha(0, 5 * MIN)]).toEqual(['há 5 min', '5 min ago']);
    expect([pt.ha(0, 10_000), en.ha(0, 10_000)]).toEqual(['agora', 'just now']);
    expect([pt.ha(null, 0), en.ha(null, 0)]).toEqual(['nunca', 'never']);
    expect([pt.daqui(5 * MIN, 0), en.daqui(5 * MIN, 0)]).toEqual(['em 5 min', 'in 5 min']);
    expect([pt.daqui(0, 5), en.daqui(0, 5)]).toEqual(['já passou', 'already passed']);
  });

  it('data no fuso da instância, na ordem do idioma e com relógio de 24 h nos dois', () => {
    const t = Date.UTC(2026, 10, 26, 18, 30, 5);
    expect([pt.noFuso('America/Manaus').hm(t), en.noFuso('America/Manaus').hm(t)]).toEqual(['14:30', '14:30']);
    expect([pt.noFuso('UTC').dia(t), en.noFuso('UTC').dia(t)]).toEqual(['26/11', '11/26']);
    expect(s(en.noFuso('UTC').dataLonga(t))).toBe('Nov 26, 2026');
    expect(s(en.noFuso('UTC').diaHora(t))).toBe('11/26, 18:30');
    expect(en.noFuso('UTC').hora(Date.UTC(2026, 10, 26, 0, 5, 9))).toBe('00:05:09');
  });

  it('o formatador de um idioma é montado uma vez', () => {
    expect(formatoDe('en')).toBe(en);
  });
});
