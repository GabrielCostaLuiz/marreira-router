// O dicionário é PURO: o motor de roteamento (`src/engine/`) lê idioma e texto daqui, e ele não pode puxar Next, React
// nem I/O. Só três arquivos da pasta tocam em framework: `servidor.ts` (cookie e cabeçalho do pedido), `cliente.tsx`
// (contexto do React) e `rico.tsx` (devolve JSX). O resto é dado.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidElement } from 'react';
import { describe, expect, it } from 'vitest';
import { IDIOMAS } from './idioma';
import { rico } from './rico';

const PASTA = fileURLToPath(new URL('.', import.meta.url));
const COM_FRAMEWORK = ['servidor.ts', 'cliente.tsx', 'rico.tsx'];
const PROIBIDOS = [/^node:/, /^next(\/|$)/, /^react(-dom)?(\/|$)/, /^@\/server/, /^@\/upstream/, /^@\/components/, /^@prisma\//, /^pg$/];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe('o dicionário é puro', () => {
  const fontes = arquivos(PASTA)
    .map((caminho) => ({ arquivo: relative(PASTA, caminho).replaceAll('\\', '/'), texto: readFileSync(caminho, 'utf8') }))
    .filter((f) => !COM_FRAMEWORK.includes(f.arquivo));

  it('encontra os dicionários dos dois idiomas', () => {
    const nomes = fontes.map((f) => f.arquivo);
    expect(nomes).toContain('idioma.ts');
    expect(nomes.filter((n) => n.startsWith('pt/')).map((n) => n.slice(3))).toEqual(nomes.filter((n) => n.startsWith('en/')).map((n) => n.slice(3)));
    expect(nomes.filter((n) => n.startsWith('pt/')).length).toBeGreaterThan(5);
  });

  it.each(fontes.map((f) => [f.arquivo, f.texto]))('%s não importa framework nem I/O (tipo pode)', (_arquivo, texto) => {
    // `import type` some na compilação: não puxa código nenhum.
    const importados = [...texto.matchAll(/^import\s+(?!type\b)[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1] ?? '');
    expect(importados.filter((i) => PROIBIDOS.some((p) => p.test(i)))).toEqual([]);
  });

  it('cada área exporta a tabela com os dois idiomas', async () => {
    for (const f of fontes.filter((x) => !x.arquivo.includes('/') && x.arquivo !== 'idioma.ts')) {
      const modulo = (await import(/* @vite-ignore */ `./${f.arquivo}`)) as Record<string, Record<string, unknown>>;
      const tabelas = Object.values(modulo);
      expect(tabelas.length, f.arquivo).toBe(1);
      expect(Object.keys(tabelas[0] ?? {}), f.arquivo).toEqual([...IDIOMAS]);
    }
  });
});

describe('rico', () => {
  it('texto sem marca volta como veio', () => {
    expect(rico('Sem nada de especial.')).toBe('Sem nada de especial.');
    expect(rico('Um acento solto ` não é código, nem ** sozinho.')).toBe('Um acento solto ` não é código, nem ** sozinho.');
  });

  it('crases viram <code> e ** vira <strong>, na ordem do texto', () => {
    const partes = rico('Rode `pnpm dev` e veja **agora** o resultado.') as unknown[];
    const forma = partes.map((p) => (isValidElement(p) ? `<${String(p.type)}>${String((p.props as { children: string }).children)}` : p));
    expect(forma).toEqual(['Rode ', '<code>pnpm dev', ' e veja ', '<strong>agora', ' o resultado.']);
  });
});
