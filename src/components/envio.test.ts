// `tentar` e o guard do envio. Uma ação do servidor (ou o cliente de login) REJEITA quando o pedido não chega: rede
// caída, proxy que cortou, painel atualizado com a página aberta. Chamada sem proteção, o que vinha depois do `await`
// nunca rodava: botão preso em "Salvando…", modal em "Aguardando…", tela em "Conferindo o convite…", e nada na tela.
// O guard reprova, pelo AST, toda chamada dessas num componente de cliente que não passe por `tentar(...)`, pelo
// `chamar` do `useEnvio()`, ou que não trate a rejeição no próprio encadeamento (`.catch(...)`, `.then(ok, erro)`).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { redirect } from 'next/navigation';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { SEM_RESPOSTA, semResposta, tentar } from './envio';

describe('tentar', () => {
  it('devolve a resposta como veio', async () => {
    expect(await tentar(async () => ({ ok: true, dados: 7 }))).toEqual({ ok: true, dados: 7 });
    expect(await tentar(async () => ({ ok: false, mensagem: 'recusado' }))).toEqual({ ok: false, mensagem: 'recusado' });
  });

  it('a rejeição vira uma falha que a tela sabe mostrar, em vez de subir', async () => {
    const r = await tentar(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(r).toBe(SEM_RESPOSTA);
    expect(semResposta(r)).toBe(true);
    expect(r).toMatchObject({ ok: false, titulo: 'Sem resposta do servidor' });
    // Uma recusa do servidor não é "sem resposta", mesmo com os mesmos campos.
    expect(semResposta({ ...SEM_RESPOSTA })).toBe(false);
  });

  it('a falha sai no idioma da página (o `<html lang>` que o servidor escreveu)', async () => {
    vi.stubGlobal('document', { documentElement: { lang: 'en' } });
    try {
      const r = await tentar(async () => {
        throw new TypeError('Failed to fetch');
      });
      expect(r).toMatchObject({ ok: false, titulo: 'No response from the server' });
      // Em inglês continua sendo "sem resposta": o reconhecimento é pela identidade do objeto, não pelo texto.
      expect(semResposta(r)).toBe(true);
      expect(r).not.toBe(SEM_RESPOSTA);
      // `lang` que não é idioma nosso cai no padrão.
      vi.stubGlobal('document', { documentElement: { lang: 'fr' } });
      expect(await tentar(async () => Promise.reject(new Error('x')))).toBe(SEM_RESPOSTA);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('o redirecionamento do Next segue o caminho dele', async () => {
    await expect(tentar(async () => redirect('/entrar'))).rejects.toMatchObject({ digest: expect.stringContaining('NEXT_REDIRECT') });
  });
});

// ─── Guard ───────────────────────────────────────────────────────────

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** Exceções por `arquivo::chamada`, sempre com o motivo. Dispensa que já não acontece reprova. */
const DISPENSAS: Record<string, string> = {};

const analisar = (caminho: string, texto: string) => ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, caminho.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

function diretiva(fonte: ts.SourceFile): string | null {
  const primeiro = fonte.statements[0];
  return primeiro && ts.isExpressionStatement(primeiro) && ts.isStringLiteral(primeiro.expression) ? primeiro.expression.text : null;
}

/** O nome mais à esquerda de `a.b.c(...)`. */
function raiz(no: ts.Expression): string | null {
  let atual = no;
  while (ts.isPropertyAccessExpression(atual)) atual = atual.expression;
  return ts.isIdentifier(atual) ? atual.text : null;
}

/** O segundo nome de `const [enviando, chamar] = useEnvio()`: o hook pode ser desestruturado com qualquer nome. */
function nomesDoEnvio(fonte: ts.SourceFile): Set<string> {
  const nomes = new Set(['tentar']);
  const olhar = (no: ts.Node) => {
    if (ts.isVariableDeclaration(no) && no.initializer && ts.isCallExpression(no.initializer) && ts.isIdentifier(no.initializer.expression) && no.initializer.expression.text === 'useEnvio' && ts.isArrayBindingPattern(no.name)) {
      const segundo = no.name.elements[1];
      if (segundo && ts.isBindingElement(segundo) && ts.isIdentifier(segundo.name)) nomes.add(segundo.name.text);
    }
    ts.forEachChild(no, olhar);
  };
  olhar(fonte);
  return nomes;
}

/** A chamada está dentro de `tentar(...)`/`chamar(...)`, ou trata a rejeição no próprio encadeamento? */
function protegida(chamada: ts.CallExpression, envio: Set<string>): boolean {
  // `acao().catch(...)`, `acao().then(ok, erro)`, inclusive com `.then(...)` no meio.
  let elo: ts.Node = chamada;
  while (ts.isPropertyAccessExpression(elo.parent) && elo.parent.expression === elo && ts.isCallExpression(elo.parent.parent) && elo.parent.parent.expression === elo.parent) {
    const metodo = elo.parent.name.text;
    const encadeada = elo.parent.parent;
    if (metodo === 'catch' || (metodo === 'then' && encadeada.arguments.length >= 2)) return true;
    elo = encadeada;
  }
  for (let pai: ts.Node | undefined = chamada.parent; pai; pai = pai.parent) {
    if (ts.isCallExpression(pai) && ts.isIdentifier(pai.expression) && envio.has(pai.expression.text)) return true;
  }
  return false;
}

/** `acoes` = nomes locais que são ação do servidor; toda chamada de `authCliente.*` também conta. */
export function violacoes(caminho: string, texto: string, acoes: ReadonlySet<string>): { id: string; linha: number }[] {
  const fonte = analisar(caminho, texto);
  const envio = nomesDoEnvio(fonte);
  const achadas: { id: string; linha: number }[] = [];
  const visitar = (no: ts.Node) => {
    if (ts.isCallExpression(no)) {
      const nome = ts.isIdentifier(no.expression) && acoes.has(no.expression.text) ? no.expression.text : ts.isPropertyAccessExpression(no.expression) && raiz(no.expression) === 'authCliente' ? no.expression.getText(fonte) : null;
      if (nome && !protegida(no, envio)) achadas.push({ id: `${caminho}::${nome}`, linha: fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1 });
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return achadas;
}

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

/** O arquivo que um `import … from '<de>'` alcança, quando é nosso (`@/…` ou relativo). */
function alvoDoImport(de: string, quemImporta: string): string | null {
  const base = de.startsWith('@/') ? join(SRC, de.slice(2)) : de.startsWith('.') ? join(dirname(quemImporta), de) : null;
  if (!base) return null;
  return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((c) => existsSync(c)) ?? null;
}

describe('toda chamada ao servidor feita por um componente de cliente trata a rejeição', () => {
  const todos = arquivos(SRC).map((c) => ({ absoluto: c, caminho: relative(SRC, c).replaceAll('\\', '/'), texto: readFileSync(c, 'utf8') }));
  const deServidor = new Set(todos.filter((f) => diretiva(analisar(f.caminho, f.texto)) === 'use server').map((f) => f.absoluto));
  const deCliente = todos.filter((f) => diretiva(analisar(f.caminho, f.texto)) === 'use client');

  /** Os nomes locais que um arquivo importa (como valor) de um arquivo `'use server'`. */
  function acoesDe(f: (typeof todos)[number]): Set<string> {
    const nomes = new Set<string>();
    for (const s of analisar(f.caminho, f.texto).statements) {
      if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || s.importClause?.isTypeOnly) continue;
      const alvo = alvoDoImport(s.moduleSpecifier.text, f.absoluto);
      const lista = s.importClause?.namedBindings;
      if (!alvo || !deServidor.has(alvo) || !lista || !ts.isNamedImports(lista)) continue;
      for (const e of lista.elements) if (!e.isTypeOnly) nomes.add(e.name.text);
    }
    return nomes;
  }

  const porArquivo = deCliente.map((f) => ({ f, acoes: acoesDe(f) }));
  const achadas = porArquivo.flatMap(({ f, acoes }) => violacoes(f.caminho, f.texto, acoes));
  const ids = [...new Set(achadas.map((a) => a.id))];

  it('enxerga as ações do servidor e quem as chama', () => {
    expect(deServidor.size).toBeGreaterThan(8);
    const quemChama = porArquivo.filter((x) => x.acoes.size > 0).map((x) => x.f.caminho);
    expect(quemChama.length).toBeGreaterThan(15);
    expect(quemChama).toContain('app/(painel)/combos/construtor.tsx');
    expect(quemChama).toContain('app/(login)/convite/do-link.tsx');
    expect([...(porArquivo.find((x) => x.f.caminho === 'app/(painel)/pools/pools.tsx')?.acoes ?? [])].sort()).toEqual(['acaoCriarPool', 'acaoEditarPool', 'acaoExcluirPool']);
  });

  it('nenhuma chamada solta', () => {
    expect(achadas.filter((a) => !(a.id in DISPENSAS)).map((a) => `${a.id} (linha ${a.linha})`)).toEqual([]);
  });

  it('nenhuma dispensa velha', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !ids.includes(d))).toEqual([]);
  });

  it('o guard pega a chamada solta e deixa passar a protegida', () => {
    const acoes = new Set(['acaoSalvar']);
    const so = (texto: string) => violacoes('x.tsx', texto, acoes).map((a) => a.id);
    // As formas que deixavam a tela presa.
    expect(so('async function f() { setEnviando(true); const r = await acaoSalvar(d); setEnviando(false); }')).toEqual(['x.tsx::acaoSalvar']);
    expect(so('useEffect(() => { void acaoSalvar(d).then((r) => ver(r)); }, []);')).toEqual(['x.tsx::acaoSalvar']);
    expect(so('async function sair() { await authCliente.signOut(); ir(); }')).toEqual(['x.tsx::authCliente.signOut']);
    expect(so('const r = await outra(() => acaoSalvar(d));')).toEqual(['x.tsx::acaoSalvar']);
    // As formas certas.
    expect(so('const r = await tentar(() => acaoSalvar(d));')).toEqual([]);
    expect(so('const [enviando, chamar] = useEnvio(); const r = await chamar(() => acaoSalvar(d));')).toEqual([]);
    expect(so('const [ocupado, mandar] = useEnvio(); const r = await mandar(async () => (novo ? await acaoSalvar(d) : await acaoSalvar(e)));')).toEqual([]);
    expect(so('const r = await tentar(async () => { const a = await acaoSalvar(d); return authCliente.signIn.email(a); });')).toEqual([]);
    expect(so('void acaoSalvar(d).then((r) => ver(r), () => falhou());')).toEqual([]);
    expect(so('void acaoSalvar(d).then((r) => ver(r)).catch(() => undefined);')).toEqual([]);
    // Passar a ação adiante sem chamar (`<form action={acaoSalvar}>`), comentário e nome parecido não contam.
    expect(so('const x = <form action={acaoSalvar} />;')).toEqual([]);
    expect(so('// await acaoSalvar(d) sem tentar() prende o botão\nconst ok = 1;')).toEqual([]);
    expect(so('const r = await acaoSalvarOutra(d);')).toEqual([]);
  });
});
