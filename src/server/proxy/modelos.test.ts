import { describe, expect, it } from 'vitest';
import { AGORA, chaveDeExemplo, fotoDeExemplo } from '@/engine/teste/foto-de-exemplo';
import { modelosDaChave, respostaDeModelos } from './modelos';

const contexto = { ip: '127.0.0.1', gasto: { diaUsd: 0, mesUsd: 0 }, agora: AGORA };
const ids = (lista: Array<{ id: string }>) => lista.map((m) => m.id);

describe('modelosDaChave', () => {
  it('lista só o que tem conta no escopo servindo: nada do Copilot (fora do escopo), nada de combo desativado', () => {
    const lista = ids(modelosDaChave(fotoDeExemplo(), chaveDeExemplo(), contexto));
    expect(lista).toContain('dev-pesado');
    expect(lista).toContain('claude-opus-5-5');
    expect(lista).toContain('glm-5.1');
    expect(lista).not.toContain('offline');
    expect(lista).not.toContain('gpt-5.4'); // só o Copilot serve, e a chave não alcança o Copilot
    expect(lista).not.toContain('gemini-3-pro'); // Antigravity fora do escopo
  });

  it('chave com lista de modelos: só os liberados', () => {
    const chave = chaveDeExemplo({ modelos: { mode: 'pattern', list: ['glm-*'], combos: ['rapido-barato'] } });
    expect(ids(modelosDaChave(fotoDeExemplo(), chave, contexto))).toEqual(['rapido-barato', 'glm-5.1', 'glm-5.1-air']);
  });

  it('IP fora da lista da chave: nada', () => {
    const chave = chaveDeExemplo({ seguranca: { ips: ['10.0.0.0/8'] } });
    expect(modelosDaChave(fotoDeExemplo(), chave, contexto)).toEqual([]);
  });
});

describe('respostaDeModelos', () => {
  const lista = [{ id: 'glm-5.1', tipo: 'modelo' as const, nome: 'GLM-5.1', contexto: 200_000 }];
  const em = new Date(AGORA);

  it('formato OpenAI', () => {
    expect(respostaDeModelos(lista, 'openai', em)).toEqual({ object: 'list', data: [{ id: 'glm-5.1', object: 'model', created: AGORA / 1000, owned_by: 'marreira-router', context_length: 200_000 }] });
  });

  it('formato Anthropic', () => {
    expect(respostaDeModelos(lista, 'anthropic', em)).toMatchObject({ data: [{ type: 'model', id: 'glm-5.1', display_name: 'GLM-5.1' }], has_more: false, first_id: 'glm-5.1' });
  });
});
