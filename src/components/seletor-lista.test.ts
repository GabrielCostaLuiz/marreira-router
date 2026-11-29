import { describe, expect, it } from 'vitest';
import { itensDasFontes, linhasPara, mover, opcoesDe, opcoesDoMapa, opcoesSimples, porDigitacao, posicaoDoPainel, primeira, primeiroDasFontes, ultima, type ItensDoSeletor } from './seletor-lista';

const ITENS: ItensDoSeletor = [
  { valor: '', rotulo: 'Todas as chaves' },
  {
    grupo: 'Brasil',
    opcoes: [
      { valor: 'America/Manaus', rotulo: 'America/Manaus' },
      { valor: 'America/Sao_Paulo', rotulo: 'America/Sao_Paulo', descricao: 'horário de Brasília' },
    ],
  },
  { grupo: 'Outros', opcoes: [{ valor: 'UTC', rotulo: 'UTC' }] },
];

describe('linhasPara', () => {
  it('sem busca, tudo, com o nome de cada grupo antes das opções dele', () => {
    expect(linhasPara(ITENS, '').map((l) => (l.tipo === 'grupo' ? `[${l.rotulo}]` : `${l.indice}:${l.opcao.valor}`))).toEqual(['0:', '[Brasil]', '1:America/Manaus', '2:America/Sao_Paulo', '[Outros]', '3:UTC']);
    expect(opcoesDe(ITENS).map((o) => o.valor)).toEqual(['', 'America/Manaus', 'America/Sao_Paulo', 'UTC']);
  });

  it('a busca ignora acento e maiúscula, olha rótulo, valor e descrição, e o grupo vazio some', () => {
    const achados = (busca: string) => linhasPara(ITENS, busca).map((l) => (l.tipo === 'grupo' ? `[${l.rotulo}]` : l.opcao.valor));
    expect(achados('sao')).toEqual(['[Brasil]', 'America/Sao_Paulo']);
    expect(achados('BRASILIA')).toEqual(['[Brasil]', 'America/Sao_Paulo']);
    expect(achados('  utc ')).toEqual(['[Outros]', 'UTC']);
    expect(achados('nada disso')).toEqual([]);
    // O índice é a posição entre as opções que sobraram: é por ele que o teclado anda.
    expect(linhasPara(ITENS, 'america').flatMap((l) => (l.tipo === 'opcao' ? [l.indice] : []))).toEqual([0, 1]);
  });
});

describe('montar opções', () => {
  it('lista de textos: o valor é o rótulo', () => {
    expect(opcoesSimples(['UTC', 'America/Manaus'])).toEqual([
      { valor: 'UTC', rotulo: 'UTC' },
      { valor: 'America/Manaus', rotulo: 'America/Manaus' },
    ]);
  });

  it('mapa de rótulos: na ordem das chaves, com a descrição quando há; `so` restringe e ordena', () => {
    const papeis = { dono: { rotulo: 'Dono', descricao: 'Tudo' }, leitor: { rotulo: 'Leitor', descricao: 'Só olha' }, operador: { rotulo: 'Operador' } };
    expect(opcoesDoMapa(papeis)).toEqual([
      { valor: 'dono', rotulo: 'Dono', descricao: 'Tudo' },
      { valor: 'leitor', rotulo: 'Leitor', descricao: 'Só olha' },
      { valor: 'operador', rotulo: 'Operador' },
    ]);
    expect(opcoesDoMapa(papeis, ['operador', 'leitor']).map((o) => o.valor)).toEqual(['operador', 'leitor']);
    expect(opcoesDoMapa({ route: 'Trocar a rota para', filter: 'Exigir das candidatas' })).toEqual([
      { valor: 'route', rotulo: 'Trocar a rota para' },
      { valor: 'filter', rotulo: 'Exigir das candidatas' },
    ]);
  });
});

describe('teclado', () => {
  const opcoes = [
    { valor: 'a', rotulo: 'Ativa' },
    { valor: 'b', rotulo: 'Bloqueada', indisponivel: 'sem conta que sirva' },
    { valor: 'c', rotulo: 'Cota alta' },
    { valor: 'd', rotulo: 'Com erro', indisponivel: true },
  ];

  it('anda pulando as indisponíveis e para na ponta', () => {
    expect(primeira(opcoes)).toBe(0);
    expect(ultima(opcoes)).toBe(2);
    expect(mover(opcoes, 0, 1)).toBe(2);
    expect(mover(opcoes, 2, 1)).toBe(2);
    expect(mover(opcoes, 2, -1)).toBe(0);
    expect(mover(opcoes, 0, -1)).toBe(0);
    expect(mover(opcoes, 0, 8)).toBe(2);
    // Nada ativo ainda: a primeira que serve.
    expect(mover(opcoes, -1, 1)).toBe(0);
    expect(mover([], -1, 1)).toBe(-1);
    expect(primeira([{ valor: 'x', rotulo: 'X', indisponivel: true }])).toBe(-1);
  });

  it('com a linha "Usar <texto>" no fim, a seta chega até ela', () => {
    expect(mover(opcoes, 2, 1, opcoes.length + 1)).toBe(4);
    expect(mover(opcoes, 4, -1, opcoes.length + 1)).toBe(2);
    expect(mover([], -1, 1, 1)).toBe(0);
  });

  it('digitar salta para a que começa com o texto; a mesma letra de novo vai à próxima', () => {
    expect(porDigitacao(opcoes, 'c', 0)).toBe(2);
    expect(porDigitacao(opcoes, 'co', 0)).toBe(2);
    // "Com erro" começa com "c" mas não dá para escolher: a volta cai de novo em "Cota alta".
    expect(porDigitacao(opcoes, 'c', 2)).toBe(2);
    expect(porDigitacao(opcoes, 'a', 2)).toBe(0);
    expect(porDigitacao(opcoes, 'z', 2)).toBe(2);
    expect(porDigitacao(opcoes, '', 2)).toBe(2);
  });
});

describe('posicaoDoPainel', () => {
  const janela = { largura: 1280, altura: 800 };

  it('abre embaixo do botão, com a largura dele, quando cabe', () => {
    const p = posicaoDoPainel({ left: 100, top: 200, bottom: 242, width: 300 }, janela, { largura: 240, alturaDesejada: 320 });
    expect(p).toMatchObject({ emCima: false, left: 100, top: 248, largura: 300, maxHeight: 320 });
    expect(p.bottom).toBeUndefined();
  });

  it('conteúdo mais largo que o botão alarga o painel, até o teto; botão de linha inteira leva o painel junto', () => {
    expect(posicaoDoPainel({ left: 100, top: 200, bottom: 242, width: 120 }, janela, { largura: 360, alturaDesejada: 320 }).largura).toBe(360);
    expect(posicaoDoPainel({ left: 100, top: 200, bottom: 242, width: 120 }, janela, { largura: 900, alturaDesejada: 320 }).largura).toBe(440);
    expect(posicaoDoPainel({ left: 100, top: 200, bottom: 242, width: 640 }, janela, { largura: 200, alturaDesejada: 320 }).largura).toBe(640);
    // Botão estreito (filtro pequeno numa tabela) com opções curtas: ainda assim uma lista legível.
    expect(posicaoDoPainel({ left: 100, top: 200, bottom: 242, width: 90 }, janela, { largura: 90, alturaDesejada: 320 }).largura).toBe(180);
  });

  it('sem espaço embaixo, abre em cima (ancorado pela base, para colar no botão)', () => {
    const p = posicaoDoPainel({ left: 100, top: 700, bottom: 742, width: 300 }, janela, { largura: 300, alturaDesejada: 320 });
    expect(p).toMatchObject({ emCima: true, bottom: 106, maxHeight: 320 });
    expect(p.top).toBeUndefined();
  });

  it('pouco espaço dos dois lados: fica onde há mais, com a altura que couber', () => {
    const baixa = { largura: 800, altura: 300 };
    const p = posicaoDoPainel({ left: 20, top: 60, bottom: 102, width: 200 }, baixa, { largura: 200, alturaDesejada: 320 });
    expect(p.emCima).toBe(false);
    expect(p.maxHeight).toBe(300 - 102 - 6 - 8);
  });

  it('nunca passa da borda da janela, nem em 320 px', () => {
    const estreita = { largura: 320, altura: 640 };
    const p = posicaoDoPainel({ left: 250, top: 100, bottom: 142, width: 60 }, estreita, { largura: 280, alturaDesejada: 320 });
    expect(p.largura).toBe(280);
    expect(p.left).toBe(320 - 8 - 280);
    // Botão mais largo que a janela (não devia, mas não pode quebrar): o painel se limita à janela.
    const largo = posicaoDoPainel({ left: 0, top: 100, bottom: 142, width: 900 }, estreita, { largura: 900, alturaDesejada: 320 });
    expect(largo).toMatchObject({ left: 8, largura: 304 });
  });
});

describe('itensDasFontes', () => {
  const rotulos = { combos: 'Combos', virtuais: 'Modelos virtuais', modelos: 'Modelos', diretos: 'Direto no provedor' };

  it('um grupo por fonte, na ordem em que o roteador resolve, sem grupo vazio', () => {
    const itens = itensDasFontes({ combos: ['codigo'], virtuais: [], modelos: ['gpt-5', { id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5', descricao: 'Claude · Codex' }], diretos: ['cc/claude-sonnet-5-5'] }, rotulos);
    expect(itens).toEqual([
      { grupo: 'Combos', opcoes: [{ valor: 'codigo', rotulo: 'codigo' }] },
      {
        grupo: 'Modelos',
        opcoes: [
          { valor: 'gpt-5', rotulo: 'gpt-5' },
          { valor: 'claude-sonnet-5-5', rotulo: 'claude-sonnet-5-5', descricao: 'Claude Sonnet 5.5 · Claude · Codex' },
        ],
      },
      { grupo: 'Direto no provedor', opcoes: [{ valor: 'cc/claude-sonnet-5-5', rotulo: 'cc/claude-sonnet-5-5' }] },
    ]);
  });

  it('o mesmo id em duas fontes fica só na primeira, e id vazio não entra', () => {
    const itens = itensDasFontes({ combos: ['rapido', ''], virtuais: ['rapido', 'barato'], modelos: ['barato', 'gpt-5', 'gpt-5'] }, rotulos);
    expect(opcoesDe(itens).map((o) => o.valor)).toEqual(['rapido', 'barato', 'gpt-5']);
  });

  it('o primeiro nome que as fontes oferecem segue a mesma ordem', () => {
    expect(primeiroDasFontes({ combos: [], virtuais: ['barato'], modelos: ['gpt-5'] })).toBe('barato');
    expect(primeiroDasFontes({ modelos: [{ id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5' }] })).toBe('claude-sonnet-5-5');
    expect(primeiroDasFontes({ diretos: ['cc/x'] })).toBe('cc/x');
    expect(primeiroDasFontes({})).toBe('');
  });

  it('uma fonte só: lista simples, sem título de grupo', () => {
    expect(itensDasFontes({ modelos: ['a', { id: 'b', nome: null }] }, rotulos)).toEqual([
      { valor: 'a', rotulo: 'a' },
      { valor: 'b', rotulo: 'b' },
    ]);
    expect(itensDasFontes({}, rotulos)).toEqual([]);
  });
});
