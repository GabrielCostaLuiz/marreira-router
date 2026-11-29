import { describe, expect, it } from 'vitest';
import { esquemaPoliticaDaInstancia } from '@/engine/esquemas';
import type { DadosDoConstrutor } from '@/server/painel/combos';
import { leitorDoConstrutor, type Alvo } from './alvo';

const conta = (id: string) => ({ id, alias: id, rotulo: id, status: 'ok' as const });

// Claude e Codex servem modelos diferentes; o OpenRouter serve qualquer um; o Gemini está conectado sem conta.
const DADOS: DadosDoConstrutor = {
  provedores: [
    { id: 'cc', nome: 'Claude Code', modelos: ['claude-sonnet-5-5', 'claude-opus-5-5'], contas: [conta('cc-1'), conta('cc-2')] },
    { id: 'cx', nome: 'OpenAI Codex', modelos: ['gpt-5.5'], contas: [conta('cx-1')] },
    { id: 'gm', nome: 'Gemini', modelos: ['gemini-3-pro', 'claude-sonnet-5-5'], contas: [] },
    { id: 'or', nome: 'OpenRouter', modelos: ['*'], contas: [conta('or-1')] },
  ],
  pools: [
    { id: 'p-claude', nome: 'Claude', membros: ['cc-1', 'cc-2'] },
    { id: 'p-codex', nome: 'Codex', membros: ['cx-1'] },
    { id: 'p-misto', nome: 'Misto', membros: ['cc-1', 'cx-1', 'sumiu'] },
    { id: 'p-vazio', nome: 'Vazio', membros: [] },
  ],
  modelos: [],
  compressao: esquemaPoliticaDaInstancia.parse({}),
};
const l = leitorDoConstrutor(DADOS);

describe('contas que servem', () => {
  it('provedor serve o que lista ou tudo (`*`); sem modelo, ninguém serve', () => {
    expect(l.serve('cc', 'claude-opus-5-5')).toBe(true);
    expect(l.serve('cc', 'gpt-5.5')).toBe(false);
    expect(l.serve('or', 'qualquer-coisa')).toBe(true);
    expect(l.serve('or', '')).toBe(false);
    expect(l.serve('nao-existe', 'gpt-5.5')).toBe(false);
  });

  it('válidas = contas do alvo que existem e cujo provedor serve o modelo', () => {
    expect(l.validas({ type: 'pool', id: 'p-misto' }, 'gpt-5.5')).toEqual(['cx-1']);
    expect(l.validas({ type: 'pool', id: 'p-misto' }, 'claude-opus-5-5')).toEqual(['cc-1']);
    expect(l.validas({ type: 'provider', id: 'gm' }, 'gemini-3-pro')).toEqual([]);
    expect(l.validas({ type: 'accounts', ids: ['cc-2', 'or-1', 'sumiu'] }, 'claude-opus-5-5')).toEqual(['cc-2', 'or-1']);
    expect(l.validas({ type: 'pool', id: 'nao-existe' }, 'gpt-5.5')).toEqual([]);
  });
});

describe('alvo ao trocar o modelo', () => {
  it('fica onde está enquanto houver uma conta que sirva, e enquanto não houver modelo', () => {
    const misto = { type: 'pool', id: 'p-misto' } as const;
    expect(l.alvoParaOModelo(misto, 'gpt-5.5')).toEqual({ alvo: misto, ajuste: null });
    expect(l.alvoParaOModelo({ type: 'pool', id: 'p-codex' }, '')).toEqual({ alvo: { type: 'pool', id: 'p-codex' }, ajuste: null });
  });

  it('pool sem conta para o modelo: passa ao primeiro pool que tem, e conta de onde saiu', () => {
    const de = { type: 'pool', id: 'p-codex' } as const;
    const para = { type: 'pool', id: 'p-claude' } as const;
    expect(l.alvoParaOModelo(de, 'claude-opus-5-5')).toEqual({ alvo: para, ajuste: { de, para } });
  });

  it('nenhum pool serve: cai no provedor que serve e tem conta', () => {
    const so = leitorDoConstrutor({ ...DADOS, pools: [{ id: 'p-codex', nome: 'Codex', membros: ['cx-1'] }] });
    const de = { type: 'pool', id: 'p-codex' } as const;
    expect(so.alvoParaOModelo(de, 'claude-opus-5-5').alvo).toEqual({ type: 'provider', id: 'cc' });
  });

  it('provedor que não serve: o primeiro que serve E tem conta (o Gemini serve mas está sem conta)', () => {
    expect(l.alvoParaOModelo({ type: 'provider', id: 'cx' }, 'claude-sonnet-5-5').alvo).toEqual({ type: 'provider', id: 'cc' });
    expect(l.alvoParaOModelo({ type: 'provider', id: 'cc' }, 'gemini-3-pro').alvo).toEqual({ type: 'provider', id: 'or' });
  });

  it('contas escolhidas: as marcadas que ainda servem ficam; sem nenhuma, vêm as contas de quem serve', () => {
    const algumas = { type: 'accounts', ids: ['cc-1', 'cx-1'] } as const;
    expect(l.alvoParaOModelo({ ...algumas, ids: [...algumas.ids] }, 'gpt-5.5').ajuste).toBeNull();
    const r = l.alvoParaOModelo({ type: 'accounts', ids: ['cx-1'] }, 'claude-opus-5-5');
    expect(r.alvo).toEqual({ type: 'accounts', ids: ['cc-1', 'cc-2'] });
    expect(r.ajuste).toEqual({ de: { type: 'accounts', ids: ['cx-1'] }, para: { type: 'accounts', ids: ['cc-1', 'cc-2'] } });
  });

  it('contas escolhidas sem nada marcado não são mexidas: a pessoa ainda está escolhendo', () => {
    const vazio = { type: 'accounts', ids: [] as string[] } as const;
    expect(l.alvoParaOModelo({ type: 'accounts', ids: [] }, 'gpt-5.5')).toEqual({ alvo: vazio, ajuste: null });
  });

  it('ninguém serve o modelo: nada muda (a prévia do estágio é quem avisa)', () => {
    const semCuringa = leitorDoConstrutor({ ...DADOS, provedores: DADOS.provedores.filter((p) => p.id !== 'or') });
    const de = { type: 'provider', id: 'cc' } as const;
    expect(semCuringa.alvoParaOModelo(de, 'modelo-que-nao-existe')).toEqual({ alvo: de, ajuste: null });
  });
});

describe('alvo ao trocar o tipo', () => {
  it('pool e provedor começam no primeiro que serve o modelo; contas, nas que o alvo atual alcançava', () => {
    const atual = { type: 'provider', id: 'cx' } as const;
    expect(l.alvoDoTipo('pool', atual, 'gpt-5.5')).toEqual({ type: 'pool', id: 'p-codex' });
    expect(l.alvoDoTipo('provider', { type: 'pool', id: 'p-claude' }, 'gpt-5.5')).toEqual({ type: 'provider', id: 'cx' });
    expect(l.alvoDoTipo('accounts', { type: 'pool', id: 'p-misto' }, 'gpt-5.5')).toEqual({ type: 'accounts', ids: ['cx-1'] });
    expect(l.alvoDoTipo('provider', atual, 'gpt-5.5')).toBe(atual);
  });

  it('sem modelo ainda: o primeiro da lista', () => {
    expect(l.alvoDoTipo('pool', { type: 'provider', id: 'cx' }, '')).toEqual({ type: 'pool', id: 'p-claude' });
    expect(l.alvoDoTipo('provider', { type: 'pool', id: 'p-codex' }, '')).toEqual({ type: 'provider', id: 'cc' });
  });
});

describe('estágio seguinte', () => {
  it('nasce com o modelo do último e o próximo provedor que o serve e ainda não está na linha', () => {
    const linha = [{ modelo: 'claude-sonnet-5-5', alvo: { type: 'pool', id: 'p-claude' } as const }];
    expect(l.proximoEstagio(linha)).toEqual({ modelo: 'claude-sonnet-5-5', alvo: { type: 'provider', id: 'or' } });
  });

  it('estágio anterior com OUTRO modelo não gasta o provedor', () => {
    const linha = [
      { modelo: 'gpt-5.5', alvo: { type: 'provider', id: 'or' } as const },
      { modelo: 'claude-opus-5-5', alvo: { type: 'provider', id: 'cc' } as const },
    ];
    expect(l.proximoEstagio(linha)).toEqual({ modelo: 'claude-opus-5-5', alvo: { type: 'provider', id: 'or' } });
  });

  it('todos os que servem já estão na linha: nasce sem modelo, para outro ser escolhido', () => {
    const linha: Array<{ modelo: string; alvo: Alvo }> = [
      { modelo: 'gpt-5.5', alvo: { type: 'provider', id: 'cx' } },
      { modelo: 'gpt-5.5', alvo: { type: 'accounts', ids: ['or-1'] } },
    ];
    expect(l.proximoEstagio(linha)).toEqual({ modelo: '', alvo: { type: 'provider', id: 'cc' } });
  });

  it('linha vazia ou último estágio sem modelo: sem modelo, no primeiro provedor', () => {
    expect(l.proximoEstagio([])).toEqual({ modelo: '', alvo: { type: 'provider', id: 'cc' } });
    expect(l.proximoEstagio([{ modelo: '', alvo: { type: 'pool', id: 'p-claude' } }])).toEqual({ modelo: '', alvo: { type: 'provider', id: 'cc' } });
  });
});
