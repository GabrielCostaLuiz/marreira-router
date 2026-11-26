import { describe, expect, it } from 'vitest';
import { ehBloqueioDaPolitica, motivoLegivel } from './rotulos';

describe('motivo de pedido não servido', () => {
  it('bloqueio da política x falha de entrega', () => {
    expect(ehBloqueioDaPolitica('modelo_fora_da_chave')).toBe(true);
    expect(ehBloqueioDaPolitica('ip_recusado')).toBe(true);
    expect(ehBloqueioDaPolitica('falha_5xx')).toBe(false);
    expect(ehBloqueioDaPolitica('sem_rota')).toBe(false);
    expect(ehBloqueioDaPolitica(null)).toBe(false);
  });
  it('em português, com o portão da falha', () => {
    expect(motivoLegivel('orcamento_esgotado')).toBe('orçamento da chave esgotado');
    expect(motivoLegivel('falha_quota')).toBe('as tentativas falharam: cota esgotada (429)');
    expect(motivoLegivel('codigo_novo_qualquer')).toBe('codigo novo qualquer');
    expect(motivoLegivel(null)).toBe('sem rota');
  });
});
