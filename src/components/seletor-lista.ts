// A parte pura do dropdown (`seletor.tsx`): que linhas mostrar para uma busca, para onde o teclado anda e onde o painel
// abre. Sem React nem DOM, para ser testada sozinha.
import { semAcento } from '@/lib/texto';

export type OpcaoDoSeletor = {
  valor: string;
  rotulo: string;
  /** Linha de apoio, menor, embaixo do rótulo. */
  descricao?: string;
  /** Aparece na lista mas não dá para escolher. Com texto, ele diz por quê. */
  indisponivel?: boolean | string;
};
export type GrupoDoSeletor = { grupo: string; opcoes: readonly OpcaoDoSeletor[] };
export type ItensDoSeletor = ReadonlyArray<OpcaoDoSeletor | GrupoDoSeletor>;

/** O que a lista desenha: o nome de um grupo, ou uma opção com a posição dela entre as opções visíveis. */
export type Linha = { tipo: 'grupo'; rotulo: string } | { tipo: 'opcao'; opcao: OpcaoDoSeletor; indice: number };

const ehGrupo = (item: OpcaoDoSeletor | GrupoDoSeletor): item is GrupoDoSeletor => 'grupo' in item;

/** Uma lista de textos em que o valor é o próprio rótulo (fuso, etiqueta, nome de quem responde). */
export function opcoesSimples(valores: readonly string[]): OpcaoDoSeletor[] {
  return valores.map((valor) => ({ valor, rotulo: valor }));
}

/**
 * As opções de um mapa `id → rótulo` ou `id → { rotulo, descricao }` (estratégia, papel, campo de regra), na ordem
 * das chaves. `so` restringe e ordena: só essas chaves, nessa ordem.
 */
export function opcoesDoMapa<K extends string>(mapa: Readonly<Record<K, string | { rotulo: string; descricao?: string }>>, so?: readonly K[]): OpcaoDoSeletor[] {
  return (so ?? (Object.keys(mapa) as K[])).map((valor) => {
    const item = mapa[valor];
    if (typeof item === 'string') return { valor, rotulo: item };
    return item.descricao ? { valor, rotulo: item.rotulo, descricao: item.descricao } : { valor, rotulo: item.rotulo };
  });
}

/** Todas as opções, na ordem em que aparecem, sem os grupos. */
export function opcoesDe(itens: ItensDoSeletor): OpcaoDoSeletor[] {
  return itens.flatMap((item) => (ehGrupo(item) ? [...item.opcoes] : [item]));
}

/** As linhas para uma busca. Grupo que ficou sem opção some; busca vazia mostra tudo. */
export function linhasPara(itens: ItensDoSeletor, busca: string): Linha[] {
  const termo = semAcento(busca.trim());
  const serve = (o: OpcaoDoSeletor) => !termo || semAcento(`${o.rotulo} ${o.valor} ${o.descricao ?? ''}`).includes(termo);
  const linhas: Linha[] = [];
  let indice = 0;
  for (const item of itens) {
    if (!ehGrupo(item)) {
      if (serve(item)) linhas.push({ tipo: 'opcao', opcao: item, indice: indice++ });
      continue;
    }
    const sobraram = item.opcoes.filter(serve);
    if (!sobraram.length) continue;
    linhas.push({ tipo: 'grupo', rotulo: item.grupo });
    for (const opcao of sobraram) linhas.push({ tipo: 'opcao', opcao, indice: indice++ });
  }
  return linhas;
}

const escolhivel = (o: OpcaoDoSeletor | undefined) => !!o && !o.indisponivel;

/** A primeira opção que dá para escolher, ou -1. */
export function primeira(opcoes: readonly OpcaoDoSeletor[]): number {
  return opcoes.findIndex(escolhivel);
}

/** A última opção que dá para escolher, ou -1. */
export function ultima(opcoes: readonly OpcaoDoSeletor[]): number {
  return opcoes.findLastIndex(escolhivel);
}

/**
 * Anda `passos` opções escolhíveis a partir de `atual` (negativo sobe), pulando as indisponíveis. Para na ponta: não dá
 * a volta. `total` é quantas posições existem (as opções mais, se houver, a linha "Usar <texto>" no fim).
 */
export function mover(opcoes: readonly OpcaoDoSeletor[], atual: number, passos: number, total = opcoes.length): number {
  const anda = (i: number) => i >= opcoes.length || escolhivel(opcoes[i]);
  let posicao = atual;
  const sentido = passos < 0 ? -1 : 1;
  for (let faltam = Math.abs(passos); faltam > 0; faltam -= 1) {
    let proxima = posicao + sentido;
    while (proxima >= 0 && proxima < total && !anda(proxima)) proxima += sentido;
    if (proxima < 0 || proxima >= total) break;
    posicao = proxima;
  }
  // Partiu de fora da lista (nada ativo) e não achou para onde ir: fica na primeira que serve.
  return posicao >= 0 && posicao < total && anda(posicao) ? posicao : primeira(opcoes);
}

/**
 * Digitar para saltar (lista sem campo de busca): a opção escolhível cujo rótulo começa com o texto. Uma letra só,
 * repetida, passa para a PRÓXIMA que começa com ela, como no <select> nativo.
 */
export function porDigitacao(opcoes: readonly OpcaoDoSeletor[], texto: string, atual: number): number {
  const termo = semAcento(texto);
  if (!termo) return atual;
  const comeca = (i: number) => escolhivel(opcoes[i]) && semAcento(opcoes[i]?.rotulo ?? '').startsWith(termo);
  const inicio = termo.length === 1 ? atual + 1 : Math.max(0, atual);
  for (let n = 0; n < opcoes.length; n += 1) {
    const i = (inicio + n) % opcoes.length;
    if (comeca(i)) return i;
  }
  return atual;
}

export type Caixa = { left: number; top: number; bottom: number; width: number };
export type PosicaoDoPainel = { left: number; top?: number; bottom?: number; largura: number; maxHeight: number; emCima: boolean };

const MARGEM = 8;
const FOLGA = 6;
const LARGURA_MINIMA = 180;
const LARGURA_MAXIMA = 440;
const ALTURA_CONFORTAVEL = 220;

/**
 * Onde o painel abre, em coordenadas da janela (ele é `position: fixed`, para não ser cortado por modal nem por tabela
 * com rolagem): embaixo do botão quando cabe uma lista confortável ou quando embaixo há mais espaço; senão em cima. A
 * largura é a do conteúdo, nunca menor que a do botão, e o painel nunca passa da borda da janela.
 */
export function posicaoDoPainel(botao: Caixa, janela: { largura: number; altura: number }, painel: { largura: number; alturaDesejada: number }): PosicaoDoPainel {
  const embaixo = janela.altura - botao.bottom - FOLGA - MARGEM;
  const emCimaCabe = botao.top - FOLGA - MARGEM;
  const emCima = embaixo < Math.min(painel.alturaDesejada, ALTURA_CONFORTAVEL) && emCimaCabe > embaixo;
  // Botão largo (campo de linha inteira): o painel acompanha, mesmo passando da largura máxima do conteúdo.
  const teto = Math.min(janela.largura - 2 * MARGEM, Math.max(LARGURA_MAXIMA, botao.width));
  const largura = Math.min(teto, Math.max(botao.width, painel.largura, LARGURA_MINIMA));
  const left = Math.max(MARGEM, Math.min(botao.left, janela.largura - MARGEM - largura));
  const maxHeight = Math.max(96, Math.min(painel.alturaDesejada, emCima ? emCimaCabe : embaixo));
  return emCima ? { left, bottom: janela.altura - botao.top + FOLGA, largura, maxHeight, emCima } : { left, top: botao.bottom + FOLGA, largura, maxHeight, emCima };
}

/** Um modelo do catálogo: o id é o que se escolhe; o nome e a nota aparecem embaixo e entram na busca. */
export type ModeloParaEscolher = { id: string; nome?: string | null; descricao?: string };

/** De onde vem o que se pode pôr num campo de modelo. Cada tela entrega as fontes que fazem sentido para ela. */
export type FontesDeModelo = {
  combos?: readonly string[];
  virtuais?: readonly string[];
  modelos?: ReadonlyArray<string | ModeloParaEscolher>;
  /** Endereço direto de um provedor: `prefixo/modelo`, `prefixo/modelo@conta`. */
  diretos?: readonly string[];
};

/** O primeiro nome que as fontes oferecem (o valor com que um campo de modelo nasce), ou ''. */
export function primeiroDasFontes(fontes: FontesDeModelo): string {
  const doCatalogo = fontes.modelos?.[0];
  return fontes.combos?.[0] ?? fontes.virtuais?.[0] ?? (typeof doCatalogo === 'string' ? doCatalogo : doCatalogo?.id) ?? fontes.diretos?.[0] ?? '';
}

/**
 * As fontes como itens do seletor, um grupo por fonte. O mesmo id em duas fontes aparece só na primeira (a ordem é a
 * de quem o roteador atende primeiro: combo, modelo virtual, modelo). Com uma fonte só, a lista dispensa o título.
 */
export function itensDasFontes(fontes: FontesDeModelo, rotulos: Record<keyof FontesDeModelo, string>): ItensDoSeletor {
  const vistos = new Set<string>();
  const novo = (o: OpcaoDoSeletor) => Boolean(o.valor) && !vistos.has(o.valor) && Boolean(vistos.add(o.valor));
  const simples = (ids: readonly string[] = []) => ids.map((id): OpcaoDoSeletor => ({ valor: id, rotulo: id })).filter(novo);
  const doCatalogo = (m: string | ModeloParaEscolher): OpcaoDoSeletor => {
    if (typeof m === 'string') return { valor: m, rotulo: m };
    const descricao = [m.nome, m.descricao].filter(Boolean).join(' · ');
    return descricao ? { valor: m.id, rotulo: m.id, descricao } : { valor: m.id, rotulo: m.id };
  };
  // A ordem das linhas é a ordem em que os ids são marcados como vistos.
  const combos = simples(fontes.combos);
  const virtuais = simples(fontes.virtuais);
  const modelos = (fontes.modelos ?? []).map(doCatalogo).filter(novo);
  const diretos = simples(fontes.diretos);
  const grupos = [
    { grupo: rotulos.combos, opcoes: combos },
    { grupo: rotulos.virtuais, opcoes: virtuais },
    { grupo: rotulos.modelos, opcoes: modelos },
    { grupo: rotulos.diretos, opcoes: diretos },
  ].filter((g) => g.opcoes.length);
  return grupos.length === 1 ? grupos[0]!.opcoes : grupos;
}
