import { describe, expect, it } from 'vitest';
import { contaPadraoDoTeste, modeloParaOTeste } from './conta-do-teste';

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

describe('modeloParaOTeste', () => {
  it('prefere o grátis; sem grátis, o primeiro de conversa', () => {
    expect(modeloParaOTeste([{ id: 'a/pago', servico: null }, { id: 'b/livre:free', servico: null }, { id: 'c/outro:free', servico: null }])).toBe('b/livre:free');
    expect(modeloParaOTeste([{ id: 'a/pago', servico: null }, { id: 'b/pago', servico: null }])).toBe('a/pago');
  });

  it('fala e transcrição ficam de fora; sem modelo de conversa, nenhum', () => {
    expect(modeloParaOTeste([{ id: 'eleven_v4', servico: 'fala' }, { id: 'scribe_v1', servico: 'transcricao' }])).toBeNull();
    expect(modeloParaOTeste([{ id: 'eleven_v4', servico: 'fala' }, { id: 'gpt', servico: null }])).toBe('gpt');
    expect(modeloParaOTeste([])).toBeNull();
  });
});
