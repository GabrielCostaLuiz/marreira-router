import { describe, expect, it } from 'vitest';
import { DIAS_DO_PERIODO, PERIODOS, diasEntre, diasPorPonto, fonteDoPeriodo, periodoDaUrl, somarDias, urlDoPeriodo } from './periodos';

describe('periodoDaUrl', () => {
  it('aceita os seis períodos e manda o resto para 24 h', () => {
    for (const p of PERIODOS) expect(periodoDaUrl(p)).toBe(p);
    expect(periodoDaUrl('15d')).toBe('24h');
    expect(periodoDaUrl(undefined)).toBe('24h');
    expect(periodoDaUrl(['7d'])).toBe('24h');
  });

  it('nome herdado de Object não passa (o `in` deixava e a página respondia 500)', () => {
    for (const nome of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'length', 'map']) expect(periodoDaUrl(nome)).toBe('24h');
  });
});

describe('fonteDoPeriodo', () => {
  it('janela corrida lê o registro; dias e "tudo" leem o resumo', () => {
    expect(PERIODOS.map(fonteDoPeriodo)).toEqual(['registro', 'registro', 'registro', 'resumo', 'resumo', 'resumo']);
    // Todo período de dias tem a contagem; é a que a fonte `resumo` usa (inclusive para conferir o 7 d contra o registro).
    expect(DIAS_DO_PERIODO).toEqual({ '7d': 7, '30d': 30, '90d': 90 });
  });
});

describe('urlDoPeriodo', () => {
  it('o padrão fica sem a busca, e a base pode ser qualquer tela', () => {
    expect(urlDoPeriodo('/', '24h')).toBe('/');
    expect(urlDoPeriodo('/', '30d')).toBe('/?periodo=30d');
    expect(urlDoPeriodo('/provedores/gcli', 'tudo')).toBe('/provedores/gcli?periodo=tudo');
  });
});

describe('contas de calendário', () => {
  it('somarDias atravessa mês, ano e bissexto sem depender do fuso de quem roda', () => {
    expect(somarDias('2026-12-07', -29)).toBe('2026-11-08');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2028-03-01', -1)).toBe('2028-02-29');
    expect(somarDias('2026-03-08', 0)).toBe('2026-03-08');
  });

  it('diasEntre é o inverso de somarDias', () => {
    expect(diasEntre('2026-11-08', '2026-12-07')).toBe(29);
    expect(diasEntre('2026-12-07', '2026-12-07')).toBe(0);
    expect(diasEntre('2026-12-07', '2026-12-01')).toBe(-6);
    expect(diasEntre('2026-01-01', somarDias('2026-01-01', 400))).toBe(400);
  });

  it('a série nunca passa de 90 pontos: cada ponto soma os dias que precisar', () => {
    expect([1, 30, 90].map(diasPorPonto)).toEqual([1, 1, 1]);
    expect(diasPorPonto(91)).toBe(2);
    expect(diasPorPonto(365)).toBe(5);
    for (const dias of [1, 89, 90, 91, 180, 366, 3650]) expect(Math.ceil(dias / diasPorPonto(dias))).toBeLessThanOrEqual(90);
  });
});
