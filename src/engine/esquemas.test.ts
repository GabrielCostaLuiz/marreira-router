import { describe, expect, it } from 'vitest';
import {
  esquemaAlvo,
  esquemaAlvosDoModeloVirtual,
  esquemaConfiguracao,
  esquemaEscopoDaChave,
  esquemaLimitesDaChave,
  esquemaModelosDaChave,
} from './esquemas';

describe('esquemas das colunas Json', () => {
  it('alvo: aceita pool, contas e provedor; recusa lista de contas vazia e tipo desconhecido', () => {
    expect(esquemaAlvo.parse({ type: 'pool', id: 'claude-max' })).toEqual({ type: 'pool', id: 'claude-max' });
    expect(esquemaAlvo.parse({ type: 'accounts', ids: ['a1'] }).type).toBe('accounts');
    expect(esquemaAlvo.safeParse({ type: 'accounts', ids: [] }).success).toBe(false);
    expect(esquemaAlvo.safeParse({ type: 'combo', id: 'x' }).success).toBe(false);
  });

  it('modelo virtual: aceita combo como alvo e exige ao menos um alvo', () => {
    expect(esquemaAlvosDoModeloVirtual.parse([{ type: 'combo', id: 'rapido-barato' }])).toHaveLength(1);
    expect(esquemaAlvosDoModeloVirtual.safeParse([]).success).toBe(false);
  });

  it('escopo da chave: vazio vira "nenhuma conta", sem seletor do cliente', () => {
    expect(esquemaEscopoDaChave.parse({})).toEqual({ providers: {}, pools: [], clientSelect: false, autoNew: true });
  });

  it('escopo da chave: "selected" exige contas', () => {
    expect(esquemaEscopoDaChave.safeParse({ providers: { cc: { mode: 'selected', accounts: [] } } }).success).toBe(false);
    expect(esquemaEscopoDaChave.parse({ providers: { cc: { mode: 'tag', tag: 'time' } } }).providers.cc).toEqual({ mode: 'tag', tag: 'time' });
  });

  it('modelos da chave: padrão libera tudo, sem modelo fixo', () => {
    expect(esquemaModelosDaChave.parse({})).toEqual({ mode: 'all', list: [], combos: [], forced: null });
  });

  it('limites: padrão é sem limite e sem teto; valor negativo é recusado', () => {
    expect(esquemaLimitesDaChave.parse({})).toEqual({ rpm: 0, tpm: 0, conc: 0, budgetDayUsd: null, budgetMonthUsd: null, onBudget: 'block' });
    expect(esquemaLimitesDaChave.safeParse({ rpm: -1 }).success).toBe(false);
  });

  it('configuração: `{}` já é válida e traz todos os padrões', () => {
    const c = esquemaConfiguracao.parse({});
    expect(c.defaults).toMatchObject({ strategy: 'quota', timeoutS: 90, keepAliveS: 15 });
    expect(c.security.lockoutAfter).toBe(5);
    expect(c.prefs.tz).toBe('America/Manaus');
  });
});
