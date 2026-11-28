import { describe, expect, it } from 'vitest';
import { destinoSeguro, linkDeConvite, linkDePrimeiroAcesso, linkPublico, tokenDoFragmento, urlPublica } from './url';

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

describe('link de primeiro acesso', () => {
  it('leva o token no fragmento (que o navegador não manda ao servidor) e a tela o lê de volta', () => {
    const antes = process.env.MR_URL_PUBLICA;
    process.env.MR_URL_PUBLICA = 'https://router.exemplo.com';
    const link = linkDePrimeiroAcesso('tokenDeExemplo_0123456789');
    expect(link).toBe('https://router.exemplo.com/primeiro-acesso#token=tokenDeExemplo_0123456789');
    expect(tokenDoFragmento(new URL(link).hash)).toBe('tokenDeExemplo_0123456789');
    const convite = linkDeConvite('tokenDeConvite_0123456789abcd');
    expect(new URL(convite).pathname).toBe('/convite');
    expect(tokenDoFragmento(new URL(convite).hash)).toBe('tokenDeConvite_0123456789abcd');
    if (antes === undefined) delete process.env.MR_URL_PUBLICA;
    else process.env.MR_URL_PUBLICA = antes;
  });

  it('fragmento vazio, sem token ou com lixo: o campo continua para digitar', () => {
    expect(tokenDoFragmento('')).toBeNull();
    expect(tokenDoFragmento('#outra=1')).toBeNull();
    expect(tokenDoFragmento('#token=<script>')).toBeNull();
    expect(tokenDoFragmento('#token=curto')).toBeNull();
  });
});
