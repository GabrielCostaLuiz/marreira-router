// Guard: estado mutável no topo de um módulo do servidor. O build do Next cria uma cópia do módulo por camada (páginas
// e rotas, ações do servidor, instrumentação): a variável vira três, e o que uma camada grava as outras não veem. Ver
// `unico.ts`. Reprova, pelo AST, em `src/server` e `src/upstream`:
//   - `let` no topo do módulo;
//   - `const` no topo que nasce como coleção VAZIA (`new Map()`, `new Set()`, `[]`, `{}`): só serve para ser preenchida.
// Coleção que já nasce com o conteúdo (`new Set(['a', 'b'])`) é constante e passa.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { unicoNoProcesso } from './unico';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const PASTAS = ['server', 'upstream'];

/** `arquivo::nome` → por que pode ser um por cópia do módulo. Dispensa que já não acontece reprova. */
const DISPENSAS: Record<string, string> = {
  'server/painel/validacao.ts::DE_ONDE_VEIO': 'preenchido na carga dos módulos, pelos esquemas da mesma cópia que depois traduz o erro deles',
  'upstream/catalogo.ts::cache': 'lista derivada do registro fixo do motor: toda cópia chega ao mesmo resultado, e nada a invalida',
  'upstream/destino.ts::conferidos': 'cache com prazo de uma conferência (lista do ambiente + DNS) que dá o mesmo resultado em qualquer cópia',
  'upstream/shims/kvStore.ts::backend': 'só os testes trocam (para o backend em memória); em produção é sempre o do Postgres',
};

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'teste' ? [] : arquivos(caminho);
    return /\.ts$/.test(nome) && !/\.test\.ts$/.test(nome) ? [caminho] : [];
  });
}

function nasceVazia(inicial: ts.Expression): boolean {
  let no = inicial;
  // `(x ??= new Map())`, `new Map() as T`, `<T>[]`: olha o que está por dentro.
  while (ts.isParenthesizedExpression(no) || ts.isAsExpression(no) || ts.isSatisfiesExpression(no) || ts.isTypeAssertionExpression(no)) no = no.expression;
  if (ts.isArrayLiteralExpression(no)) return no.elements.length === 0;
  if (ts.isObjectLiteralExpression(no)) return no.properties.length === 0;
  if (ts.isNewExpression(no) && ts.isIdentifier(no.expression) && ['Map', 'Set', 'WeakMap', 'WeakSet', 'Array'].includes(no.expression.text)) return (no.arguments?.length ?? 0) === 0;
  return false;
}

export function estadoDeModulo(caminho: string, fonte: string): string[] {
  const arvore = ts.createSourceFile(caminho, fonte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const achados: string[] = [];
  for (const instrucao of arvore.statements) {
    if (!ts.isVariableStatement(instrucao)) continue;
    const mutavel = (instrucao.declarationList.flags & ts.NodeFlags.Let) !== 0;
    for (const d of instrucao.declarationList.declarations) {
      const nome = d.name.getText();
      if (mutavel || (d.initializer && nasceVazia(d.initializer))) achados.push(nome);
    }
  }
  return achados;
}

describe('unicoNoProcesso', () => {
  it('cria uma vez e devolve o mesmo objeto a quem pedir pelo nome', () => {
    let criados = 0;
    const criar = () => ({ n: ++criados });
    const a = unicoNoProcesso('teste-do-unico', criar);
    const b = unicoNoProcesso('teste-do-unico', criar);
    expect(a).toBe(b);
    expect(criados).toBe(1);
    expect(unicoNoProcesso('teste-do-unico-2', criar)).not.toBe(a);
    // Nome que todo objeto herda não devolve o que já existe na cadeia de protótipos.
    expect(unicoNoProcesso('constructor', () => 'meu')).toBe('meu');
  });
});

describe('estado do servidor é um por processo', () => {
  const fontes = PASTAS.flatMap((p) => arquivos(join(SRC, p))).map((caminho) => ({ arquivo: relative(SRC, caminho).replaceAll('\\', '/'), texto: readFileSync(caminho, 'utf8') }));
  const achados = fontes.flatMap((f) => estadoDeModulo(f.arquivo, f.texto).map((nome) => `${f.arquivo}::${nome}`));

  it('encontra os módulos do servidor', () => {
    expect(fontes.length).toBeGreaterThan(60);
    expect(fontes.map((f) => f.arquivo)).toContain('server/foto.ts');
  });

  it('nenhum módulo guarda estado mutável no topo (use unicoNoProcesso)', () => {
    expect(achados.filter((a) => !(a in DISPENSAS))).toEqual([]);
  });

  it('não há dispensa sobrando', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !achados.includes(d))).toEqual([]);
  });

  // O guard nas duas direções.
  it('pega let, coleção vazia e as formas embrulhadas; deixa passar o que é constante', () => {
    expect(estadoDeModulo('x.ts', 'let atual: Foto | null = null;')).toEqual(['atual']);
    expect(estadoDeModulo('x.ts', 'const cache = new Map<string, number>();')).toEqual(['cache']);
    expect(estadoDeModulo('x.ts', 'const fila: Registro[] = [];')).toEqual(['fila']);
    expect(estadoDeModulo('x.ts', 'const vistos = (new Set() as Set<string>);')).toEqual(['vistos']);
    expect(estadoDeModulo('x.ts', "const FIXOS = new Set(['a', 'b']); const LIMITE = 10; const log = logDaArea('x');")).toEqual([]);
    expect(estadoDeModulo('x.ts', "const estado = unicoNoProcesso('x', () => ({ cache: new Map() }));")).toEqual([]);
    // Dentro de função não é estado de módulo.
    expect(estadoDeModulo('x.ts', 'function f() { let n = 0; const m = new Map(); return [n, m]; }')).toEqual([]);
  });
});
