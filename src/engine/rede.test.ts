import { describe, expect, it } from 'vitest';
import { ipNaFaixa, ipPermitido } from './rede';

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
