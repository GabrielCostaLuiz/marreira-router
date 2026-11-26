import { describe, expect, it } from 'vitest';
import { destinoSeguro, linkPublico, urlPublica } from './url';

describe('destinoSeguro', () => {
  it.each([
    ['/combos', '/combos'],
    ['/chaves/nova?x=1', '/chaves/nova?x=1'],
    ['//evil.example/x', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['/api/auth/sign-out', '/'],
    ['/v1/models', '/'],
    ['', '/'],
    [null, '/'],
  ])('%s → %s', (volta, esperado) => {
    expect(destinoSeguro(volta)).toBe(esperado);
  });
});

describe('urlPublica', () => {
  it('padrão localhost e sem barra no fim', () => {
    const antes = process.env.MR_URL_PUBLICA;
    delete process.env.MR_URL_PUBLICA;
    expect(urlPublica()).toBe('http://localhost:20140');
    process.env.MR_URL_PUBLICA = 'https://router.exemplo.com/';
    expect(linkPublico('primeiro-acesso')).toBe('https://router.exemplo.com/primeiro-acesso');
    process.env.MR_URL_PUBLICA = 'ftp://x';
    expect(() => urlPublica()).toThrow(/http/);
    if (antes === undefined) delete process.env.MR_URL_PUBLICA;
    else process.env.MR_URL_PUBLICA = antes;
  });
});
