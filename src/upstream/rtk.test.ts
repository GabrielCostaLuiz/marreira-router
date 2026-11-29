// Adaptador dos filtros do RTK: o que cada um reconhece, o que nunca pode sumir, e por que os outros ficaram de fora.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildOutput } from 'open-sse/rtk/filters/buildOutput.js';
import { gitStatus } from 'open-sse/rtk/filters/gitStatus.js';
import { tree } from 'open-sse/rtk/filters/tree.js';
import { describe, expect, it } from 'vitest';
import { ARQUIVOS_EM_USO, BLOCO_MAXIMO, cortarOMeio, LINHA_MAXIMA, resumirSaida } from './rtk';

const RAIZ = join(__dirname, '..', '..');

/** Filtro do vendor que não usamos, e por quê. Um que chegue num sync reprova até entrar aqui ou em `FILTROS`. */
const FORA: Record<string, string> = {
  'gitStatus.js': 'responde "nada a commitar" quando só há arquivo não rastreado',
  'tree.js': 'some com a entrada cujo nome tem "director" e "file"',
  'buildOutput.js': 'joga fora o diagnóstico',
  'dedupLog.js': 'a etapa de linhas repetidas do compressor faz o mesmo sem perder a conta nem cortar em 2000 linhas',
  'readNumbered.js': 'corta leitura de arquivo: o agente relê o trecho, é cortado de novo e entra em laço',
};

const repetir = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('\n');

describe('filtros do vendor', () => {
  it('todo filtro está classificado: em uso ou fora com o motivo', () => {
    const doVendor = readdirSync(join(RAIZ, 'vendor', '9router', 'open-sse', 'rtk', 'filters')).filter((a) => a.endsWith('.js'));
    expect([...ARQUIVOS_EM_USO, ...Object.keys(FORA)].sort()).toEqual(doVendor.sort());
  });

  it('o código do app só alcança o RTK por este adaptador, e o adaptador só importa de rtk/', () => {
    const arquivos = (pasta: string): string[] => readdirSync(pasta, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(join(pasta, e.name)) : /\.tsx?$/.test(e.name) ? [join(pasta, e.name)] : []));
    const quemImporta = arquivos(join(RAIZ, 'src')).filter((a) => !/\.test\.ts$|\.d\.ts$/.test(a) && /from 'open-sse\/rtk\//.test(readFileSync(a, 'utf8')));
    expect(quemImporta.map((a) => a.replaceAll('\\', '/').split('/src/').at(-1))).toEqual(['upstream/rtk.ts']);
    const importados = [...readFileSync(join(__dirname, 'rtk.ts'), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
    expect(importados.every((i) => i.startsWith('open-sse/rtk/'))).toBe(true);
  });

  // Se um sync corrigir um destes, o teste avisa: aí vale reconsiderar o filtro.
  it('os três defeitos que deixaram filtros de fora seguem lá, e o adaptador não passa por eles', () => {
    const soNaoRastreado = ['On branch main', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)', '\tnovo.ts', '', 'nothing added to commit but untracked files present'].join('\n');
    expect(gitStatus(soNaoRastreado)).toContain('nothing to commit');
    expect(resumirSaida(soNaoRastreado)).toBeNull();

    const arvore = ['.', '├── src', '│   └── directory-profile.ts', '└── README.md', '', '2 directories, 2 files'].join('\n');
    expect(tree(arvore)).not.toContain('directory-profile.ts');
    expect(resumirSaida(arvore)).toBeNull();

    const build = ['> tsc', '', "src/a.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.", 'npm error Lifecycle script `build` failed with error:', 'npm error code 2'].join('\n');
    expect(buildOutput(build)).not.toContain('TS2322');
    expect(resumirSaida(build)).toBeNull();
  });
});

describe('resumirSaida', () => {
  it('git diff: corta o trecho enorme, mantém arquivo e contagem, e não manda rodar o rtk', () => {
    const diff = ['diff --git a/x.ts b/x.ts', 'index 111..222 100644', '--- a/x.ts', '+++ b/x.ts', '@@ -0,0 +1,300 @@', repetir(300, (i) => `+linha ${i}`)].join('\n');
    const r = resumirSaida(diff);
    expect(r?.filtro).toBe('git-diff');
    expect(r?.texto).toContain('x.ts');
    expect(r?.texto).toContain('+300 -0');
    expect(r?.texto).toContain('lines truncated');
    expect(r?.texto).not.toContain('rtk');
  });

  it('git diff com renomeação, binário ou mensagem de commit na frente fica como veio (o filtro apagaria)', () => {
    const trecho = ['@@ -0,0 +1,300 @@', repetir(300, (i) => `+linha ${i}`)].join('\n');
    expect(resumirSaida(`diff --git a/a.ts b/b.ts\nsimilarity index 90%\nrename from a.ts\nrename to b.ts\n${trecho}`)).toBeNull();
    expect(resumirSaida(`diff --git a/a.png b/a.png\nBinary files a/a.png and b/a.png differ\ndiff --git a/x b/x\n${trecho}`)).toBeNull();
    expect(resumirSaida(`commit 1234567\nAuthor: A <a@b.c>\n\n    assunto\n\ndiff --git a/x b/x\n${trecho}`)).toBeNull();
  });

  it('git log: cabeçalho, autor, data e assunto ficam; commit decorado deixa o bloco como veio', () => {
    const commit = (i: number) => `commit ${String(i).padStart(40, 'a')}\nAuthor: A <a@b.c>\nDate:   Sat Nov 29 2026\n\n    assunto ${i}\n\n    ${'corpo do commit '.repeat(20)}\n`;
    const r = resumirSaida(repetir(6, commit));
    expect(r?.filtro).toBe('git-log');
    for (let i = 0; i < 6; i++) expect(r?.texto).toContain(`assunto ${i}`);
    expect(resumirSaida(repetir(6, (i) => commit(i).replace(/^(commit \w+)/, '$1 (tag: v1)')))).toBeNull();
  });

  it('grep: agrupa por arquivo', () => {
    const r = resumirSaida(repetir(12, (i) => `src/server/proxy/executor-do-proxy.ts:${i * 3 + 1}:  const valor = ${i};`));
    expect(r?.filtro).toBe('grep');
    expect(r?.texto).toContain('src/server/proxy/executor-do-proxy.ts (12)');
  });

  it('não toma por grep: log com hora, host e porta, diagnóstico de compilador, caminho do Windows, linha fora da forma', () => {
    expect(resumirSaida(repetir(40, (i) => `12:30:${String(i).padStart(2, '0')} INFO pedido atendido em ${i} ms`))).toBeNull();
    expect(resumirSaida(repetir(40, (i) => `2026-11-29T12:30:${i} INFO pedido ${i}`))).toBeNull();
    expect(resumirSaida(repetir(40, (i) => `db.exemplo.com:5432: conexão ${i} aberta`))).toBeNull();
    expect(resumirSaida(repetir(40, (i) => `src/a.ts:${i + 1}:7: error TS2322: tipo errado ${i}`))).toBeNull();
    expect(resumirSaida(repetir(40, (i) => `C:\\projeto\\a.ts:${i + 1}: const x = ${i}`))).toBeNull();
    expect(resumirSaida(`${repetir(40, (i) => `src/a.ts:${i + 1}: const x = ${i}`)}\n[mais 120 resultados]`)).toBeNull();
  });

  it('find e lista do Cursor: agrupam por pasta', () => {
    expect(resumirSaida(repetir(40, (i) => `./src/app/pasta-comprida/arquivo-${i}.ts`))?.filtro).toBe('find');
    expect(resumirSaida(`Result of search in '.' (total 30 files):\n${repetir(30, (i) => `- src/app/pasta/arquivo-${i}.ts`)}`)?.filtro).toBe('search-list');
    expect(resumirSaida(repetir(40, (i) => `o e/ou a frase ${i}: não é caminho`))).toBeNull();
  });

  it('ls: nenhum nome some; com uma pasta que o filtro esconde (dist, node_modules), o bloco fica como veio', () => {
    const linha = (nome: string, pasta = false) => `${pasta ? 'd' : '-'}rw-r--r-- 1 usuario grupo   4096 Nov 29 12:30 ${nome}`;
    const nomes = ['a.ts', 'b com espaço.md', 'c.json', 'src', 'LICENSE', 'zz.txt', 'yy.txt'];
    const r = resumirSaida(['total 40', linha('.', true), linha('..', true), ...nomes.map((n) => linha(n, n === 'src'))].join('\n'));
    expect(r?.filtro).toBe('ls');
    for (const n of nomes) expect(r?.texto).toContain(n);
    expect(resumirSaida(['total 40', ...nomes.map((n) => linha(n)), linha('dist', true)].join('\n'))).toBeNull();
  });

  it('linha comprida demais ou bloco grande demais não chega às expressões do vendor', () => {
    const inicio = Date.now();
    expect(resumirSaida(`total 40\n${repetir(10, () => `-rw-r--r-- 1 a b 1 ${' '.repeat(80_000)}x`)}`)).toBeNull();
    expect(resumirSaida(`./a/${'x'.repeat(LINHA_MAXIMA)}`)).toBeNull();
    expect(resumirSaida(repetir(Math.ceil(BLOCO_MAXIMO / 20) + 1, (i) => `./pasta/arquivo-${100_000 + i}`))).toBeNull();
    expect(Date.now() - inicio).toBeLessThan(1_000);
  });

  it('texto comum e texto vazio ficam como vieram', () => {
    for (const texto of ['', '\n\n', 'Olá, mundo', repetir(60, (i) => `linha ${i} de um texto qualquer`)]) expect(resumirSaida(texto)).toBeNull();
  });
});

describe('cortarOMeio', () => {
  it('fica o começo e o fim, com a conta do que saiu; saída curta não é cortada', () => {
    const r = cortarOMeio(repetir(400, (i) => `linha ${i}`));
    expect(r).toContain('linha 0\n');
    expect(r?.endsWith('linha 399')).toBe(true);
    expect(r).toContain('+220 lines truncated');
    expect(cortarOMeio(repetir(200, (i) => `linha ${i}`))).toBeNull();
  });
});
