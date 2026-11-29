import { describe, expect, it } from 'vitest';
import { cronometro } from './fases';

function relogio() {
  let t = 0;
  return { agora: () => t, andar: (ms: number) => void (t += ms) };
}

describe('cronômetro das fases', () => {
  it('fecha fases seguidas, soma as repetidas e mostra o total', () => {
    const r = relogio();
    const c = cronometro(r.agora);
    r.andar(2);
    c.fechar('auth');
    r.andar(3.25);
    c.fechar('body');
    c.medir('compress', () => r.andar(1));
    c.medir('compress', () => r.andar(4));
    c.somar('upstream', 10);
    r.andar(10);
    expect(c.cabecalho()).toBe('auth;dur=2.0, body;dur=3.3, compress;dur=5.0, upstream;dur=10.0, total;dur=20.3');
  });

  it('trecho que lança ainda conta', () => {
    const r = relogio();
    const c = cronometro(r.agora);
    expect(() =>
      c.medir('compress', () => {
        r.andar(7);
        throw new Error('x');
      }),
    ).toThrow('x');
    expect(c.cabecalho()).toContain('compress;dur=7.0');
  });
});
