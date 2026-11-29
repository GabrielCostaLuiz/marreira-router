// Os princípios do compressor, como propriedades sobre conversas geradas com semente fixa: prefixo estável entre turnos,
// cache frio igual a quente, estrutura e ids intactos, sessão igual, falha aberta, e nenhuma dependência de relógio.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERFIS_DE_COMPRESSAO, type PerfilDeCompressao } from '@/engine/esquemas';
import { sessaoDoCliente } from '@/upstream';
import { medirCorpo } from '../tamanho';
import { ETAPAS } from './etapas';
import { aplicarEdicoes, BLOCO_MINIMO, comprimirCorpo, ETAPAS_DO_PERFIL } from './index';
import { esvaziarCache } from './lru';

type Corpo = Record<string, unknown>;

function gerador(semente: number) {
  let s = semente;
  // Os bits baixos deste gerador se repetem em ciclo curto: usa os altos.
  return (n: number) => ((s = (Math.imul(s, 1_103_515_245) + 12_345) & 0x7fffffff) >>> 12) % n;
}

const SAIDAS: Array<(n: (m: number) => number) => string> = [
  (n) => JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ id: i, nome: `item ${n(1000)}`, ok: true })), null, 2),
  (n) => Array.from({ length: 80 }, (_, i) => `linha ${n(3) ? 'repetida sempre igual, com bastante texto' : i}`).join('\n'),
  () => `\x1b[32m${'passou em tudo\n'.repeat(60)}\x1b[0m`,
  (n) => Array.from({ length: 60 }, (_, i) => `src/app/pasta-${n(4)}/arquivo-${i}.ts`).join('\n'),
  (n) => Array.from({ length: 400 }, (_, i) => `saída ${i} ${n(9999)}`).join('\n'),
  () => 'On branch main\n'.padEnd(700, 'x'),
  () => 'curta',
];

/** Uma conversa de agente no formato da Anthropic, com `turnos` idas e voltas. */
function conversa(semente: number, turnos: number): Corpo {
  const n = gerador(semente);
  const messages: Corpo[] = [{ role: 'user', content: 'conserte o projeto' }];
  for (let t = 0; t < turnos; t++) {
    const [nome, entrada] = ([['Bash', { command: 'pnpm test' }], ['Read', { file_path: 'a.ts' }], ['mcp__x__listar', {}]] as const)[n(3)]!;
    messages.push({ role: 'assistant', content: [{ type: 'text', text: `passo ${t}` }, { type: 'tool_use', id: `t${t}`, name: nome, input: entrada }] });
    messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${t}`, content: SAIDAS[n(SAIDAS.length)]!(n), ...(n(8) === 0 ? { is_error: true } : {}) }] });
  }
  return { model: 'claude-opus-5-5', system: 'instruções', metadata: { user_id: 'user_abc_account__session_123' }, messages };
}

const comprimido = (corpo: Corpo, perfil: PerfilDeCompressao) => aplicarEdicoes(corpo, comprimirCorpo(corpo, 'claude', perfil).edicoes) as Corpo & { messages: Corpo[] };

/** A estrutura sem o texto das saídas: o que não pode mudar. */
const esqueleto = (corpo: Corpo) => JSON.parse(JSON.stringify(corpo, (chave, valor: unknown) => (chave === 'content' && typeof valor === 'string' ? '<texto>' : valor)) as string) as unknown;

beforeEach(esvaziarCache);
afterEach(() => vi.restoreAllMocks());

describe.each(PERFIS_DE_COMPRESSAO)('perfil %s', (perfil) => {
  it('o prefixo do turno N é byte a byte o do turno N+1', () => {
    for (let semente = 1; semente <= 25; semente++) {
      const inteira = conversa(semente, 12) as Corpo & { messages: Corpo[] };
      const final = comprimido(inteira, perfil);
      for (const ate of [5, 11, 17]) {
        esvaziarCache();
        const parcial = comprimido({ ...inteira, messages: inteira.messages.slice(0, ate) }, perfil);
        expect(JSON.stringify(parcial.messages)).toBe(JSON.stringify(final.messages.slice(0, ate)));
      }
    }
  });

  it('cache frio = cache quente, e duas execuções são iguais sem relógio nem sorteio', () => {
    const agora = vi.spyOn(Date, 'now');
    const sorteio = vi.spyOn(Math, 'random');
    for (let semente = 1; semente <= 15; semente++) {
      const corpo = conversa(semente, 10);
      esvaziarCache();
      const fria = comprimirCorpo(corpo, 'claude', perfil);
      const quente = comprimirCorpo(corpo, 'claude', perfil);
      expect(quente.edicoes).toEqual(fria.edicoes);
      expect(quente.etapas).toEqual(fria.etapas);
    }
    expect(agora).not.toHaveBeenCalled();
    expect(sorteio).not.toHaveBeenCalled();
  });

  it('só troca texto: estrutura, ids e pareamento ficam; nada cresce; a conta bate', () => {
    for (let semente = 1; semente <= 25; semente++) {
      const corpo = conversa(semente, 10);
      const antes = structuredClone(corpo);
      const r = comprimirCorpo(corpo, 'claude', perfil);
      const novo = aplicarEdicoes(corpo, r.edicoes);
      expect(corpo).toEqual(antes);
      expect(esqueleto(novo)).toEqual(esqueleto(corpo));
      for (const e of r.edicoes) expect(e.para.length).toBeLessThan(e.de.length);
      expect(r.antes).toBe(medirCorpo(corpo).caracteres);
      expect(r.depois).toBe(medirCorpo(novo).caracteres);
      expect(Object.values(r.etapas).reduce((s, e) => s + e.caracteres, 0)).toBe(r.antes - r.depois);
    }
  });

  it('a sessão que o motor deduz é a mesma', () => {
    for (let semente = 1; semente <= 10; semente++) {
      const corpo: Corpo = conversa(semente, 6);
      delete corpo.metadata;
      expect(sessaoDoCliente({}, comprimido(corpo, perfil))).toBe(sessaoDoCliente({}, corpo));
    }
  });

  it('leitura de arquivo nunca muda (a não ser a cópia idêntica de uma anterior)', () => {
    const json = JSON.stringify({ a: Array.from({ length: 200 }, (_, i) => i) }, null, 2);
    const leitura = (id: string, texto: string) => [
      { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Read', input: { file_path: `${id}.json` } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: texto }] },
    ];
    const corpo = { messages: [...leitura('r1', json), ...leitura('r2', `${json}\n`), ...leitura('r3', json)] };
    const novo = comprimido(corpo, perfil) as unknown as typeof corpo;
    expect(novo.messages[1]).toEqual(corpo.messages[1]);
    expect(novo.messages[3]).toEqual(corpo.messages[3]);
    expect(JSON.stringify(novo.messages[5])).toContain('Identical to the earlier Read result');
  });

  it('saída de erro: só as etapas sem perda', () => {
    const texto = Array.from({ length: 400 }, (_, i) => `erro ${i}`).join('\n');
    const corpo = { messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 'e', name: 'Bash', input: { command: 'pnpm build' } }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'e', is_error: true, content: texto }] }] };
    expect(comprimirCorpo(corpo, 'claude', perfil).edicoes).toEqual([]);
  });
});

describe('perfis', () => {
  it('cada um economiza ao menos o que o anterior economiza', () => {
    const conversas = Array.from({ length: 10 }, (_, i) => conversa(i + 1, 20));
    for (const c of conversas) {
      const [seguro, equilibrado, agressivo] = PERFIS_DE_COMPRESSAO.map((p) => comprimirCorpo(c, 'claude', p).depois);
      expect(equilibrado).toBeLessThanOrEqual(seguro!);
      expect(agressivo).toBeLessThanOrEqual(equilibrado!);
    }
    const soma = (p: PerfilDeCompressao) => conversas.reduce((s, c) => s + comprimirCorpo(c, 'claude', p).depois, 0);
    expect(soma('seguro')).toBeLessThan(conversas.reduce((s, c) => s + medirCorpo(c).caracteres, 0));
    expect(soma('equilibrado')).toBeLessThan(soma('seguro'));
    expect(soma('agressivo')).toBeLessThan(soma('equilibrado'));
  });

  it('o seguro não perde informação: nada dele é etapa com perda', () => {
    expect(ETAPAS_DO_PERFIL.seguro.filter((e) => e === 'resumo' || e === 'corte')).toEqual([]);
  });

  it('bloco pequeno passa como veio', () => {
    const pequeno = { messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 'p', name: 'x', input: {} }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'p', content: `{ "a": ${' '.repeat(BLOCO_MINIMO - 20)} 1 }` }] }] };
    expect(comprimirCorpo(pequeno, 'claude', 'agressivo').edicoes).toEqual([]);
  });
});

describe('cópia entre turnos', () => {
  const saida = 'x'.repeat(2_000);
  const par = (id: string) => [
    { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'git status' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: saida }] },
  ];
  const corpo = { messages: [...par('a'), ...par('b'), ...par('c')] };

  it('a primeira fica inteira, as outras apontam para ela', () => {
    const r = comprimirCorpo(corpo, 'claude', 'seguro');
    expect(r.edicoes.map((e) => e.caminho[1])).toEqual([3, 5]);
    expect(r.etapas.copia).toMatchObject({ blocos: 2 });
  });

  it('não aponta quando o provedor pode apagar a primeira; limpar só o raciocínio não atrapalha', () => {
    const com = (extra: Corpo) => comprimirCorpo({ ...corpo, ...extra }, 'claude', 'seguro').edicoes.length;
    expect(com({ context_management: { edits: [{ type: 'clear_tool_uses_20250919' }] } })).toBe(0);
    expect(com({ context_management: { edits: [{ type: 'clear_thinking_20251015' }, { type: 'compact_20260112' }] } })).toBe(0);
    expect(com({ context_management: { edits: [{ type: 'clear_thinking_20251015' }] } })).toBe(2);
    expect(com({ truncation: 'auto' })).toBe(0);
  });

  it('o ponteiro não corta um emoji no meio', () => {
    const comEmoji = `${'a'.repeat(79)}😀😀 ${'resto '.repeat(200)}`;
    const pares = JSON.parse(JSON.stringify(corpo.messages.slice(0, 4)).replaceAll(saida, comEmoji)) as Corpo[];
    expect(comprimirCorpo({ messages: pares }, 'claude', 'seguro').edicoes[0]!.para.isWellFormed()).toBe(true);
  });
});

describe('falha aberta', () => {
  it('etapa que lança deixa o bloco sem ela, e as outras valem', () => {
    vi.spyOn(ETAPAS, 'json').mockImplementation(() => {
      throw new Error('quebrou');
    });
    const texto = `\x1b[31m${JSON.stringify({ a: Array.from({ length: 300 }, (_, i) => i) }, null, 2)}`;
    const corpo = { messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 'j', name: 'x', input: {} }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'j', content: texto }] }] };
    const r = comprimirCorpo(corpo, 'claude', 'seguro');
    expect(r.edicoes).toHaveLength(1);
    expect(r.edicoes[0]!.para).toBe(texto.slice(5));
  });

  it('etapa que devolve vazio ou maior é ignorada', () => {
    vi.spyOn(ETAPAS, 'linhas').mockImplementation(() => '');
    vi.spyOn(ETAPAS, 'ansi').mockImplementation((t) => `${t}${t}`);
    const corpo = { messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 'j', name: 'x', input: {} }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'j', content: 'texto '.repeat(300) }] }] };
    expect(comprimirCorpo(corpo, 'claude', 'seguro').edicoes).toEqual([]);
  });

  it('corpo que faz o leitor lançar segue como veio', () => {
    const armadilha = Object.defineProperty({}, 'messages', {
      enumerable: true,
      get() {
        throw new Error('armadilha');
      },
    }) as Corpo;
    expect(comprimirCorpo(armadilha, 'claude', 'seguro')).toMatchObject({ edicoes: [], antes: 0, depois: 0, etapas: {} });
  });
});
