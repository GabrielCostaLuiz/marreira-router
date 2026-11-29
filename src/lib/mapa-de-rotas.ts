// Geometria do mapa de rotas (o `MR.routemap` do protótipo): três colunas num SVG de 1000 de largura. Entrada
// (chaves) → decisão (combos e modelo direto) → saída (contas, agrupadas por provedor com um colchete). Pura: o
// servidor manda os dados, o componente desenha. Trilho aceso = teve requisição nas últimas 24 h.
type StatusDaConta = 'ok' | 'warn' | 'cooldown' | 'error' | 'paused';

/** O nó do meio para pedido sem combo (`prefixo/modelo`, modelo virtual, automático). */
export const DIRETO = 'direto';

export type DadosDoMapa = {
  chaves: Array<{ id: string; nome: string; pedidos: number }>;
  combos: Array<{ id: string; estagios: number; pedidos: number }>;
  contas: Array<{ id: string; ref: string; provedorId: string; sigla: string; status: StatusDaConta; cotaPct: number | null }>;
  /** De chave para combo/direto e de combo/direto para conta; `n` = requisições nas últimas 24 h. */
  arestas: Array<{ de: string; para: string; n: number }>;
};

export const COLUNAS = { chaveE: 0, chaveD: 210, meioE: 400, meioD: 600, contaE: 770, contaD: 940 } as const;
const LINHA = 28;
const ENTRE_GRUPOS = 10;
const TOPO = 44;

export type NoDoMapa =
  | { coluna: 0; id: string; y: number; rotulo: string; sub: string }
  | { coluna: 1; id: string; y: number; rotulo: string; sub: string; tipo: 'combo' | 'direto' }
  | { coluna: 2; id: string; y: number; conta: DadosDoMapa['contas'][number] };

export type ArestaDoMapa = { de: string; para: string; n: number; d: string; classe: 'live' | 'idle' | 'stop' | 'hold'; largura: number };

export type Mapa = { altura: number; nos: NoDoMapa[]; arestas: ArestaDoMapa[]; grupos: Array<{ sigla: string; y0: number; y1: number }> };

/** O que o mapa escreve nos nós, no idioma da tela (`pecas.mapa` do dicionário, com os números já no formato dele). */
export type TextosDoMapa = { pedidos: (n: number) => string; estagios: (n: number) => string; ultimas24h: string; direto: string; diretoExemplo: string };

export function montarMapa(dados: DadosDoMapa, t: TextosDoMapa): Mapa {
  let y = TOPO;
  const yDaConta = new Map<string, number>();
  const grupos: Mapa['grupos'] = [];
  let atual: { sigla: string; provedorId: string; y0: number } | null = null;
  for (const c of dados.contas) {
    if (!atual || atual.provedorId !== c.provedorId) {
      if (atual) {
        grupos.push({ sigla: atual.sigla, y0: atual.y0, y1: y - 4 });
        y += ENTRE_GRUPOS;
      }
      atual = { sigla: c.sigla, provedorId: c.provedorId, y0: y };
    }
    yDaConta.set(c.id, y + LINHA / 2);
    y += LINHA;
  }
  if (atual) grupos.push({ sigla: atual.sigla, y0: atual.y0, y1: y - 4 });
  // Sem conta nenhuma, as colunas da esquerda ainda precisam de espaço.
  const altura = Math.max(y + 12, TOPO + 60 * Math.max(dados.chaves.length, dados.combos.length + 1));
  const espalhar = (n: number, i: number) => TOPO + ((altura - TOPO - 12) / n) * (i + 0.5);

  const nos: NoDoMapa[] = [
    ...dados.chaves.map((k, i): NoDoMapa => ({ coluna: 0, id: k.id, y: espalhar(dados.chaves.length, i), rotulo: k.nome, sub: `${t.pedidos(k.pedidos)} · ${t.ultimas24h}` })),
    ...dados.combos.map((c, i): NoDoMapa => ({ coluna: 1, id: c.id, y: espalhar(dados.combos.length + 1, i), rotulo: c.id, sub: `${t.estagios(c.estagios)} · ${t.pedidos(c.pedidos)}`, tipo: 'combo' })),
    { coluna: 1, id: DIRETO, y: espalhar(dados.combos.length + 1, dados.combos.length), rotulo: t.direto, sub: t.diretoExemplo, tipo: 'direto' },
    ...dados.contas.map((c): NoDoMapa => ({ coluna: 2, id: c.id, y: yDaConta.get(c.id) ?? TOPO, conta: c })),
  ];
  const porId = new Map(nos.map((n) => [n.id, n]));
  const arestas: ArestaDoMapa[] = [];
  for (const a of dados.arestas) {
    const de = porId.get(a.de);
    const para = porId.get(a.para);
    if (!de || !para) continue;
    const status = para.coluna === 2 ? para.conta.status : null;
    const classe: ArestaDoMapa['classe'] = status === 'error' ? 'stop' : status === 'cooldown' ? 'hold' : status === 'paused' || a.n < 1 ? 'idle' : 'live';
    arestas.push({ ...a, d: trilho(de, para), classe, largura: a.n >= 1 ? Math.min(3.2, 1.2 + a.n / 9) : 1.1 });
  }
  return { altura, nos, arestas, grupos };
}

function trilho(a: NoDoMapa, b: NoDoMapa): string {
  const x1 = a.coluna === 0 ? COLUNAS.chaveD : COLUNAS.meioD;
  const x2 = b.coluna === 1 ? COLUNAS.meioE : COLUNAS.contaE;
  const dx = (x2 - x1) * 0.5;
  return `M${x1} ${a.y.toFixed(1)} C${x1 + dx} ${a.y.toFixed(1)} ${x2 - dx} ${b.y.toFixed(1)} ${x2} ${b.y.toFixed(1)}`;
}

/** O que acende quando o foco está num nó: ele, os vizinhos e, a partir de uma chave, as contas dos combos dela. */
export function ligadosA(id: string, mapa: Pick<Mapa, 'nos' | 'arestas'>): Set<string> {
  const ligados = new Set([id]);
  const vizinhas = mapa.arestas.filter((a) => a.de === id || a.para === id);
  for (const a of vizinhas) {
    ligados.add(a.de);
    ligados.add(a.para);
  }
  if (mapa.nos.find((n) => n.id === id)?.coluna === 0) for (const a of vizinhas) for (const x of mapa.arestas) if (x.de === a.para) ligados.add(x.para);
  return ligados;
}
