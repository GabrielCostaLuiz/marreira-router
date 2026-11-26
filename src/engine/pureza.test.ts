// Guard: o motor de roteamento (src/engine/) é PURO. Nada de I/O nem de framework: é isso que deixa o mesmo motor
// servir o proxy, o Simulador e o dry-run, e ser testado em milissegundos. Falha o CI se alguém importar o proibido.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PASTA = fileURLToPath(new URL('.', import.meta.url));
const PROIBIDOS = [/^node:/, /^(fs|path|os|net|http|https|child_process|crypto)$/, /^@\/server/, /^@\/upstream/, /^@\/generated/, /^@prisma\//, /^next(\/|$)/, /^pg$/, /^undici$/];
const CHAMADAS_PROIBIDAS = [/\bfetch\s*\(/, /\bDate\.now\s*\(/, /\bMath\.random\s*\(/, /\bprocess\./];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.ts$/.test(nome) && !/\.test\.ts$/.test(nome) ? [caminho] : [];
  });
}

describe('o motor de roteamento é puro', () => {
  const fontes = arquivos(PASTA).map((caminho) => ({ caminho: relative(PASTA, caminho), texto: readFileSync(caminho, 'utf8') }));

  it('encontra os arquivos do motor', () => {
    expect(fontes.map((f) => f.caminho)).toContain('planejar.ts');
  });

  it.each(fontes.map((f) => [f.caminho, f.texto]))('%s não importa I/O nem framework', (_caminho, texto) => {
    const importados = [...texto.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1] ?? '');
    expect(importados.filter((i) => PROIBIDOS.some((p) => p.test(i)))).toEqual([]);
  });

  it.each(fontes.map((f) => [f.caminho, f.texto]))('%s não lê relógio, sorteio nem ambiente (são injetados)', (_caminho, texto) => {
    const semComentarios = texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(CHAMADAS_PROIBIDAS.filter((p) => p.test(semComentarios)).map(String)).toEqual([]);
  });
});
