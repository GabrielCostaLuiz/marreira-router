import { describe, expect, it } from 'vitest';
import { textosDoMotor } from '@/i18n/motor';
import { ordenar, pressao, type Entrada } from './estrategias';
import type { Conta, Provedor } from './tipos';

const H = 3_600_000;
const AGORA = 1_800_000_000_000;

const provedor = { id: 'cc', upstreamId: 'claude', nome: 'Claude Code', tipo: 'oauth' } as Provedor;
const conta = (alias: string, extra: Partial<Conta> = {}): Conta => ({
  id: `cc.${alias}`, provedorId: 'cc', alias, rotulo: alias, tags: [], prioridade: 1, peso: 100,
  status: 'ok', cooldownAte: null, ultimoErro: null, circuito: 'closed', cotas: [], esperasPorModelo: {}, maxSimultaneas: 0, emCurso: 0, ...extra,
});
const entrada = (c: Conta, extra: Partial<Entrada> = {}): Entrada => ({ conta: c, provedor, estatistica: undefined, custoZero: true, ...extra });

/** Aleatório determinístico: devolve a sequência dada, em ciclo. */
const sequencia = (...valores: number[]) => {
  let i = 0;
  return () => valores[i++ % valores.length] ?? 0;
};
const ctx = (extra: Partial<Parameters<typeof ordenar>[2]> = {}) => ({ aleatorio: sequencia(0), vezDoRodizio: 0, modelo: undefined, agora: AGORA, textos: textosDoMotor['pt-BR'].posicao, ...extra });
const aliases = (lista: Array<{ conta: Conta }>) => lista.map((e) => e.conta.alias);

describe('ordenar', () => {
  it('quota: mais folga primeiro; a que renova mais cedo desempata a favor dela', () => {
    const a = conta('a', { cotas: [{ rotulo: '5 h', usadoPct: 64, renovaEm: AGORA + 72 * 60_000 }] });
    const b = conta('b', { cotas: [{ rotulo: '5 h', usadoPct: 91, renovaEm: AGORA + 38 * 60_000 }] });
    const c = conta('c', { cotas: [{ rotulo: '5 h', usadoPct: 60, renovaEm: AGORA + 100 * H }] });
    const saida = ordenar([entrada(a), entrada(b), entrada(c)], 'quota', ctx());
    // a: 36 + ~8,8 de bônus = 44,8; c: 40 (renova longe); b: 9 + ~9,4 = 18,4
    expect(aliases(saida)).toEqual(['a', 'c', 'b']);
    expect(saida[0]?.motivo).toBe('folga de 36% na cota');
  });

  it('quota: conta sem cota informada é tratada como folgada e o motivo diz isso', () => {
    const saida = ordenar([entrada(conta('a', { cotas: [{ rotulo: 'x', usadoPct: 50, renovaEm: null }] })), entrada(conta('b'))], 'quota', ctx());
    expect(aliases(saida)).toEqual(['b', 'a']);
    expect(saida[0]?.motivo).toBe('sem cota informada pelo provedor');
  });

  it('priority: menor número primeiro, empate pelo apelido', () => {
    const saida = ordenar([entrada(conta('z', { prioridade: 2 })), entrada(conta('b', { prioridade: 1 })), entrada(conta('a', { prioridade: 1 }))], 'priority', ctx());
    expect(aliases(saida)).toEqual(['a', 'b', 'z']);
  });

  it('round-robin: gira a lista pela vez do alvo', () => {
    const lista = [entrada(conta('a')), entrada(conta('b')), entrada(conta('c'))];
    expect(aliases(ordenar(lista, 'round-robin', ctx({ vezDoRodizio: 0 })))).toEqual(['a', 'b', 'c']);
    expect(aliases(ordenar(lista, 'round-robin', ctx({ vezDoRodizio: 1 })))).toEqual(['b', 'c', 'a']);
    expect(aliases(ordenar(lista, 'round-robin', ctx({ vezDoRodizio: 5 })))).toEqual(['c', 'a', 'b']);
  });

  it('weighted: proporcional ao peso, peso zero nunca sai primeiro', () => {
    const lista = [entrada(conta('a', { peso: 25 })), entrada(conta('b', { peso: 75 })), entrada(conta('z', { peso: 0 }))];
    expect(ordenar(lista, 'weighted', ctx({ aleatorio: sequencia(0.1) }))[0]?.conta.alias).toBe('a'); // 0,1 × 100 = 10 < 25
    expect(ordenar(lista, 'weighted', ctx({ aleatorio: sequencia(0.5) }))[0]?.conta.alias).toBe('b');
    expect(ordenar(lista, 'weighted', ctx({ aleatorio: sequencia(0.999) }))[0]?.conta.alias).toBe('b');
  });

  it('least-used: menos tokens nas últimas 5 h primeiro', () => {
    const saida = ordenar(
      [entrada(conta('a'), { estatistica: { p95Ms: null, tokens5h: 48_200_000 } }), entrada(conta('b'), { estatistica: { p95Ms: null, tokens5h: 1_500 } })],
      'least-used',
      ctx(),
    );
    expect(aliases(saida)).toEqual(['b', 'a']);
    expect(saida[1]?.motivo).toBe('48,2 mi tokens nas últimas 5 h');
  });

  it('latency: das duas sorteadas fica a de menor p95; o resto por p95', () => {
    const lista = [
      entrada(conta('a'), { estatistica: { p95Ms: 3100, tokens5h: 0 } }),
      entrada(conta('b'), { estatistica: { p95Ms: 900, tokens5h: 0 } }),
      entrada(conta('c'), { estatistica: { p95Ms: 5000, tokens5h: 0 } }),
    ];
    // embaralhar com aleatório 0 → [b, c, a]; das duas primeiras (b, c) vence b
    const saida = ordenar(lista, 'latency', ctx({ aleatorio: sequencia(0) }));
    expect(aliases(saida)).toEqual(['b', 'a', 'c']);
    expect(saida[0]?.motivo).toContain('melhor de duas');
  });

  it('latency: conta ainda sem medida vence o sorteio (para ser medida), em vez de nunca receber tráfego', () => {
    const medida = entrada(conta('medida'), { estatistica: { p95Ms: 900, tokens5h: 0 } });
    const nova = entrada(conta('nova'));
    for (const sorteio of [0, 0.99]) {
      const saida = ordenar([medida, nova], 'latency', ctx({ aleatorio: sequencia(sorteio) }));
      expect(aliases(saida)[0]).toBe('nova');
      expect(saida[0]?.motivo).toContain('sem medida');
    }
  });

  it('cost: sem custo por uso primeiro', () => {
    const modelo = { id: 'm', nome: 'm', contexto: 1, capacidades: [], precoEntrada: 5, precoSaida: 25 };
    const saida = ordenar([entrada(conta('paga'), { custoZero: false }), entrada(conta('assinatura'))], 'cost', ctx({ modelo }));
    expect(aliases(saida)).toEqual(['assinatura', 'paga']);
    expect(saida[1]?.motivo).toBe('US$ 30.00 por milhão (entrada + saída)');
  });

  it('random: embaralha com o aleatório injetado (sem perder ninguém)', () => {
    const lista = [entrada(conta('a')), entrada(conta('b')), entrada(conta('c'))];
    expect(aliases(ordenar(lista, 'random', ctx({ aleatorio: sequencia(0.99, 0.99) }))).sort()).toEqual(['a', 'b', 'c']);
  });

  it('pressao: maior uso entre as janelas', () => {
    expect(pressao(conta('a', { cotas: [{ rotulo: '5 h', usadoPct: 30, renovaEm: null }, { rotulo: 'semana', usadoPct: 77, renovaEm: null }] }))).toBe(77);
  });
});
