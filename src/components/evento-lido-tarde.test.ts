// Guard: `evento.currentTarget` lido DEPOIS que o evento acabou. O React zera `currentTarget` assim que o handler
// retorna; ler dentro de uma função que roda depois (a função entregue ao `setState`, um timer, um `.then`) ou depois
// de um `await` devolve `null`. Foi o que derrubava `/combos/novo`: `setEstagios((x) => ... ev.currentTarget.value)`
// só quebrava na SEGUNDA mudança de estado, quando o React deixa de rodar a função na hora e a executa no render.
// O certo é ler numa constante no começo do handler. (`target` não entra: ele continua valendo depois do evento.)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** Exceções por `arquivo::regra`, sempre com o motivo. Dispensa que já não acontece reprova. */
const DISPENSAS: Record<string, string> = {};

type Funcao = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration | ts.MethodDeclaration;
const ehFuncao = (no: ts.Node): no is Funcao => ts.isArrowFunction(no) || ts.isFunctionExpression(no) || ts.isFunctionDeclaration(no) || ts.isMethodDeclaration(no);
const declara = (f: Funcao, nome: string) => f.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === nome);

/** Há um `await` da própria função (não de uma função de dentro) que termina antes de `no`? */
function depoisDeAwait(dona: Funcao, no: ts.Node): boolean {
  let achou = false;
  const olhar = (n: ts.Node) => {
    if (achou || (n !== dona && ehFuncao(n))) return;
    if (ts.isAwaitExpression(n) && n.getEnd() <= no.getStart()) achou = true;
    else ts.forEachChild(n, olhar);
  };
  olhar(dona);
  return achou;
}

export function violacoes(caminho: string, texto: string): { id: string; linha: number }[] {
  const fonte = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, caminho.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const achadas: { id: string; linha: number }[] = [];
  const visitar = (no: ts.Node, pilha: Funcao[]) => {
    const aqui = ehFuncao(no) ? [...pilha, no] : pilha;
    if (ts.isPropertyAccessExpression(no) && no.name.text === 'currentTarget' && ts.isIdentifier(no.expression)) {
      const nome = no.expression.text;
      let dona = -1;
      for (let i = aqui.length - 1; i >= 0 && dona < 0; i--) if (declara(aqui[i]!, nome)) dona = i;
      if (dona >= 0) {
        const linha = fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1;
        if (dona < aqui.length - 1) achadas.push({ id: `${caminho}::dentro-de-funcao-adiada`, linha });
        else if (depoisDeAwait(aqui[dona]!, no)) achadas.push({ id: `${caminho}::depois-de-await`, linha });
      }
    }
    ts.forEachChild(no, (filho) => visitar(filho, aqui));
  };
  visitar(fonte, []);
  return achadas;
}

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe('evento lido tarde', () => {
  const fontes = arquivos(SRC).map((c) => ({ caminho: relative(SRC, c).replaceAll('\\', '/'), texto: readFileSync(c, 'utf8') }));
  const achadas = fontes.flatMap((f) => violacoes(f.caminho, f.texto));
  const ids = [...new Set(achadas.map((a) => a.id))];

  it('varre a interface (inclusive o construtor de combo, onde o defeito nasceu)', () => {
    expect(fontes.map((f) => f.caminho)).toContain('app/(painel)/combos/construtor.tsx');
    expect(fontes.filter((f) => f.texto.includes('currentTarget')).length).toBeGreaterThan(20);
  });

  it('nenhum currentTarget lido dentro de função adiada nem depois de await', () => {
    expect(achadas.filter((a) => !(a.id in DISPENSAS)).map((a) => `${a.id} (linha ${a.linha})`)).toEqual([]);
  });

  it('nenhuma dispensa velha', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !ids.includes(d))).toEqual([]);
  });

  it('o guard pega as duas formas do defeito e deixa passar a leitura na hora', () => {
    const so = (texto: string) => violacoes('x.tsx', texto).map((a) => a.id);
    // As formas que quebravam: a função do setState e o que vem depois do await.
    expect(so('const f = (ev) => mudar(1, (x) => ({ ...x, estrategia: ev.currentTarget.value }));')).toEqual(['x.tsx::dentro-de-funcao-adiada']);
    expect(so('const f = (ev) => setTimeout(() => ir(ev.currentTarget.value), 300);')).toEqual(['x.tsx::dentro-de-funcao-adiada']);
    expect(so('async function enviar(e) { await salvar(); e.currentTarget?.reset(); }')).toEqual(['x.tsx::depois-de-await']);
    // As formas certas: constante antes, leitura direta, e o argumento do próprio await (avaliado antes de esperar).
    expect(so('const f = (ev) => { const v = ev.currentTarget.value; mudar(1, (x) => ({ ...x, v })); };')).toEqual([]);
    expect(so('const f = (e) => setNome(e.currentTarget.value);')).toEqual([]);
    expect(so('async function enviar(e) { const form = e.currentTarget; await salvar(); form.reset(); }')).toEqual([]);
    expect(so('async function enviar(e) { await salvar(new FormData(e.currentTarget)); }')).toEqual([]);
    // `target` continua valendo depois do evento, e um `e` de outra função não é o evento desta.
    expect(so('const f = (e) => setTimeout(() => ver(e.target), 0);')).toEqual([]);
    expect(so('const fora = (e) => { if (!ancora.current?.contains(e.target)) fechar(); };')).toEqual([]);
    expect(so('// ev.currentTarget dentro de (x) => ... quebra\nconst ok = 1;')).toEqual([]);
  });
});
