import { describe, expect, it } from 'vitest';
import { contaPadraoDoTeste } from './conta-do-teste';

describe('contaPadraoDoTeste', () => {
  it('a mais saudável agora; empate fica com a primeira na ordem de prioridade', () => {
    expect(contaPadraoDoTeste([{ id: 'a', status: 'cooldown' }, { id: 'b', status: 'ok' }, { id: 'c', status: 'ok' }])?.id).toBe('b');
    expect(contaPadraoDoTeste([{ id: 'a', status: 'paused' }, { id: 'b', status: 'error' }, { id: 'c', status: 'warn' }])?.id).toBe('c');
  });

  it('só pausadas ainda testa por uma delas; sem conta, nenhuma', () => {
    expect(contaPadraoDoTeste([{ id: 'a', status: 'paused' }])?.id).toBe('a');
    expect(contaPadraoDoTeste([])).toBeNull();
  });
});
