import { describe, expect, it } from 'vitest';
import { cidrValido, ipNaFaixa, ipPermitido } from './rede';

describe('ipNaFaixa', () => {
  it.each([
    ['127.0.0.1', '127.0.0.1/32', true],
    ['127.0.0.1', '127.0.0.1', true],
    ['192.168.0.24', '192.168.0.0/24', true],
    ['192.168.1.24', '192.168.0.0/24', false],
    ['140.82.115.9', '140.82.112.0/20', true],
    ['10.0.3.18', '0.0.0.0/0', true],
    ['::ffff:127.0.0.1', '127.0.0.1/32', true],
    ['::1', '::1/128', true],
    ['2001:db8::1', '2001:db8::/32', true],
    ['2001:db9::1', '2001:db8::/32', false],
    ['127.0.0.1', '::1/128', false],
    ['lixo', '127.0.0.1/32', false],
    ['127.0.0.1', '127.0.0.1/40', false],
    ['999.0.0.1', '0.0.0.0/0', false],
    // Faixa malformada nunca casa. Antes: tamanho vazio era lido como /0 (o mundo inteiro), `1e1` como /10, e o que
    // vinha depois da segunda barra era ignorado. A tela recusa gravar assim; a conferência não pode depender disso.
    ['177.12.40.9', '10.0.0.0/', false],
    ['177.12.40.9', '10.0.0.0/ ', false],
    ['10.9.9.9', '10.0.0.0/1e1', false],
    ['10.9.9.9', '10.0.0.0/8/1', false],
    ['10.9.9.9', '10.0.0.0/+8', false],
  ])('%s em %s → %s', (ip, cidr, esperado) => {
    expect(ipNaFaixa(ip, cidr)).toBe(esperado);
  });
});

describe('ipPermitido', () => {
  it('lista vazia libera qualquer IP; com lista, IP desconhecido é recusado', () => {
    expect(ipPermitido('177.12.40.9', [])).toBe(true);
    expect(ipPermitido(null, ['127.0.0.1/32'])).toBe(false);
    expect(ipPermitido('177.12.40.9', ['127.0.0.1/32', '192.168.0.0/24'])).toBe(false);
    expect(ipPermitido('192.168.0.9', ['127.0.0.1/32', '192.168.0.0/24'])).toBe(true);
  });
});

describe('cidrValido', () => {
  it('aceita IP solto e rede em CIDR, v4 e v6', () => {
    for (const ok of ['127.0.0.1', '10.0.0.0/8', '0.0.0.0/0', '192.168.0.1/32', '2001:db8::/32', '::1', '::ffff:10.0.0.1']) expect(cidrValido(ok), ok).toBe(true);
  });
  it('recusa prefixo fora da faixa, octeto inválido e lixo', () => {
    for (const ruim of ['10.0.0.0/33', '256.1.1.1', '10.0.0/8', '10.0.0.0/', '10.0.0.0/8/1', 'localhost', '2001:db8::/129', '1.2.3.4/x']) expect(cidrValido(ruim), ruim).toBe(false);
  });
});
