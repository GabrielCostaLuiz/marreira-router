// Geometria do mapa de rotas: contas agrupadas por provedor, trilho aceso só com tráfego, cor pelo estado da conta e
// o foco de uma chave alcançando as contas dos combos dela.
import { describe, expect, it } from 'vitest';
import { DIRETO, ligadosA, montarMapa as montar, type DadosDoMapa } from './mapa-de-rotas';

const textos = { pedidos: (n: number) => `${n} pedidos`, estagios: (n: number) => `${n} estágios`, ultimas24h: '24 h', direto: 'Modelo direto', diretoExemplo: 'prefixo/modelo@conta' };
const montarMapa = (d: DadosDoMapa) => montar(d, textos);

const conta = (id: string, provedorId: string, status: DadosDoMapa['contas'][number]['status'] = 'ok') => ({ id, ref: `${provedorId}@${id}`, provedorId, sigla: provedorId.toUpperCase(), status, cotaPct: null });

const dados: DadosDoMapa = {
  chaves: [{ id: 'k1', nome: 'Notebook', pedidos: 12 }],
  combos: [{ id: 'dev', estagios: 2, pedidos: 12 }],
  contas: [conta('a', 'cc'), conta('b', 'cc', 'cooldown'), conta('c', 'cx', 'error')],
  arestas: [
    { de: 'k1', para: 'dev', n: 12 },
    { de: 'k1', para: DIRETO, n: 0 },
    { de: 'dev', para: 'a', n: 12 },
    { de: 'dev', para: 'b', n: 0 },
    { de: 'dev', para: 'c', n: 3 },
    { de: 'dev', para: 'sumiu', n: 5 },
  ],
};

describe('mapa de rotas', () => {
  it('agrupa as contas por provedor e liga só o que existe', () => {
    const m = montarMapa(dados);
    expect(m.grupos.map((g) => g.sigla)).toEqual(['CC', 'CX']);
    expect(m.nos.filter((n) => n.coluna === 1).map((n) => n.id)).toEqual(['dev', DIRETO]);
    expect(m.arestas).toHaveLength(5); // a que aponta para conta removida some
    expect(m.nos.flatMap((n) => (n.coluna === 2 ? [] : [n.sub]))).toEqual(['12 pedidos · 24 h', '2 estágios · 12 pedidos', 'prefixo/modelo@conta']);
  });

  it('trilho aceso só com tráfego; conta com erro ou em espera pinta o trilho dela', () => {
    const classe = Object.fromEntries(montarMapa(dados).arestas.map((a) => [`${a.de}>${a.para}`, a.classe]));
    expect(classe).toEqual({ 'k1>dev': 'live', [`k1>${DIRETO}`]: 'idle', 'dev>a': 'live', 'dev>b': 'hold', 'dev>c': 'stop' });
  });

  it('foco numa chave acende os combos dela e as contas desses combos', () => {
    const m = montarMapa(dados);
    expect([...ligadosA('k1', m)].sort()).toEqual(['a', 'b', 'c', 'dev', DIRETO, 'k1'].sort());
    expect([...ligadosA('c', m)].sort()).toEqual(['c', 'dev']);
  });
});
