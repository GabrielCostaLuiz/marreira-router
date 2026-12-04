import { describe, expect, it } from 'vitest';
import { ehBloqueioDaPolitica, rotulosDe } from './rotulos';

const { ESTADO_DA_CONTA, motivoLegivel } = rotulosDe('pt-BR');

describe('motivo de pedido não servido', () => {
  it('bloqueio da política x falha de entrega', () => {
    expect(ehBloqueioDaPolitica('modelo_fora_da_chave')).toBe(true);
    expect(ehBloqueioDaPolitica('ip_recusado')).toBe(true);
    expect(ehBloqueioDaPolitica('falha_5xx')).toBe(false);
    expect(ehBloqueioDaPolitica('sem_rota')).toBe(false);
    expect(ehBloqueioDaPolitica('conta_ocupada')).toBe(false); // todas as contas no teto: falha de entrega, não política
    expect(ehBloqueioDaPolitica(null)).toBe(false);
  });
  it('em português, com o portão da falha', () => {
    expect(motivoLegivel('orcamento_esgotado')).toBe('orçamento da chave esgotado');
    expect(motivoLegivel('falha_quota')).toBe('as tentativas falharam: cota esgotada ou sem saldo (429, 402)');
    expect(motivoLegivel('codigo_novo_qualquer')).toBe('codigo novo qualquer');
    expect(motivoLegivel(null)).toBe('sem rota');
  });
  it('em inglês, o mesmo código', () => {
    const en = rotulosDe('en');
    expect(en.motivoLegivel('orcamento_esgotado')).toBe('key budget exhausted');
    expect(en.motivoLegivel('falha_quota')).toBe('the attempts failed: quota exhausted or out of credit (429, 402)');
    expect(en.motivoLegivel(null)).toBe('no route');
  });
  it('rótulo gravado em português sai no idioma; o que o provedor chama do próprio jeito passa', () => {
    const en = rotulosDe('en');
    expect(['Janela de 5 h', 'Semanal', 'Créditos', 'Premium', 'constructor'].map(en.janelaDeCota)).toEqual(['5 h window', 'Weekly', 'Credits', 'Premium', 'constructor']);
    expect(rotulosDe('pt-BR').janelaDeCota('Janela de 5 h')).toBe('Janela de 5 h');
    expect([en.identificacao('chave …1234'), en.identificacao('a@b.com')]).toEqual(['key …1234', 'a@b.com']);
    expect(rotulosDe('pt-BR').identificacao('chave …1234')).toBe('chave …1234');
  });
  it('código que coincide com algo herdado de Object não vira lixo na tela', () => {
    // O código vem do banco: `falha_constructor` e `toString` não podem ler a cadeia de protótipos.
    expect(motivoLegivel('falha_constructor')).toBe('as tentativas falharam: constructor');
    expect(motivoLegivel('toString')).toBe('toString');
    expect(motivoLegivel('constructor')).toBe('constructor');
  });
});

describe('rótulos por idioma', () => {
  it('a cor do estado é a mesma nos dois idiomas; só o texto muda', () => {
    const en = rotulosDe('en');
    expect(ESTADO_DA_CONTA.cooldown).toEqual({ rotulo: 'Em espera', lamp: 'hold' });
    expect(en.ESTADO_DA_CONTA.cooldown).toEqual({ rotulo: 'Cooling down', lamp: 'hold' });
    expect(en.CIRCUITO.open).toEqual({ rotulo: 'Open', lamp: 'stop', descricao: 'Out of routing until the next probe' });
    expect(Object.keys(en.ESTADO_DA_CONTA)).toEqual(Object.keys(ESTADO_DA_CONTA));
    expect(rotulosDe('en')).toBe(en);
  });
});
