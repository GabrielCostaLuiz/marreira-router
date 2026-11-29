// Guard: componente de cliente não formata data, hora nem número por conta própria (`Intl.*`, `toLocale*`). O painel
// mostra tudo no fuso DA INSTÂNCIA (`noFuso`, de `src/lib/formato.ts`); o `Intl` direto num componente usa o fuso de
// quem olha. O servidor (UTC no container) e o navegador (Manaus) escreviam datas diferentes para o mesmo instante: a
// hidratação divergia e a tela mostrava um dia a mais ou a menos que o resto do painel. O certo: o servidor entrega o
// texto pronto, ou o componente recebe o fuso e usa o `noFuso`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** Exceções por arquivo, sempre com o motivo. Dispensa que já não acontece reprova. */
const DISPENSAS: Record<string, string> = {};

const semComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const ehDeCliente = (texto: string) => /^\s*['"]use client['"]/.test(semComentarios(texto));
const PROIBIDO = /\bIntl\.[A-Z]\w+|\.toLocale(?:Date|Time)?String\(/;

export const formataPorConta = (texto: string) => ehDeCliente(texto) && PROIBIDO.test(semComentarios(texto));

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : arquivos(caminho);
    return /\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe('data e número no navegador', () => {
  const fontes = arquivos(SRC).map((c) => ({ caminho: relative(SRC, c).replaceAll('\\', '/'), texto: readFileSync(c, 'utf8') }));
  const achados = fontes.filter((f) => formataPorConta(f.texto)).map((f) => f.caminho);

  it('varre os componentes de cliente', () => {
    expect(fontes.filter((f) => ehDeCliente(f.texto)).length).toBeGreaterThan(40);
  });

  it('nenhum componente de cliente usa Intl ou toLocale direto', () => {
    expect(achados.filter((c) => !(c in DISPENSAS))).toEqual([]);
  });

  it('nenhuma dispensa velha', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !achados.includes(d))).toEqual([]);
  });

  it('o guard pega as formas do defeito e deixa passar o resto', () => {
    const cliente = (codigo: string) => formataPorConta(`'use client';\n${codigo}`);
    expect(cliente("const d = new Date(iso).toLocaleDateString('pt-BR');")).toBe(true);
    expect(cliente("const d = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(x);")).toBe(true);
    expect(cliente('const n = total.toLocaleString();')).toBe(true);
    // Texto pronto do servidor, o formatador do projeto, comentário e nome parecido passam.
    expect(cliente('const d = `Cadastrada em ${c.criadaEm}`;')).toBe(false);
    expect(cliente('const datas = noFuso(fuso); const d = datas.dataLonga(r.em);')).toBe(false);
    expect(cliente('// new Intl.DateTimeFormat() aqui usaria o fuso do navegador\nconst ok = 1;')).toBe(false);
    expect(cliente('const x = internacional.Intlx;')).toBe(false);
    // No servidor (sem a diretiva) o fuso é sempre o do processo: lá o `Intl` é de quem monta o formatador.
    expect(formataPorConta("export const f = new Intl.NumberFormat('pt-BR');")).toBe(false);
  });
});
