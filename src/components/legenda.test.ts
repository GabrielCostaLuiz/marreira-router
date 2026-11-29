// Guard: todo <legend> fica num <fieldset> cuja classe tem a distância dele escrita no CSS. <legend> não é item flex: o
// `gap` do fieldset não chega a ele, e o rótulo do grupo sai colado no que vem embaixo (era 0 px em doze lugares).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const ESTILO = readFileSync(join(SRC, 'app/estilos/marreira.css'), 'utf8');

/** As classes de fieldset com `margin-bottom` no legend, lidas do CSS. */
const COM_DISTANCIA = [...ESTILO.matchAll(/\.([\w-]+) > legend \{[^}]*margin-bottom/g)].map((m) => m[1]!);

/** Cada <legend> com a classe do <fieldset> em que está. */
export function legendas(codigo: string): string[] {
  return codigo
    .split(/<legend[\s>]/)
    .slice(0, -1)
    .map((antes) => /className="([^"]*)"/.exec(antes.slice(antes.lastIndexOf('<fieldset')))?.[1] ?? '');
}
export const semDistancia = (codigo: string) => legendas(codigo).filter((classes) => !classes.split(' ').some((c) => COM_DISTANCIA.includes(c)));

function telas(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : telas(caminho);
    return nome.endsWith('.tsx') ? [caminho] : [];
  });
}

describe('rótulo de grupo', () => {
  it('nenhum <legend> em fieldset sem a distância dele no CSS', () => {
    const fontes = telas(SRC).map((c) => ({ caminho: relative(SRC, c).replaceAll('\\', '/'), codigo: readFileSync(c, 'utf8') }));
    expect(fontes.flatMap((f) => semDistancia(f.codigo).map((classe) => `${f.caminho}: fieldset "${classe}"`))).toEqual([]);
    expect(fontes.flatMap((f) => legendas(f.codigo)).length).toBeGreaterThan(8);
  });

  it('pega o fieldset sem distância e não reprova o que a tem', () => {
    expect(semDistancia('<fieldset className="grupo"><legend>X</legend></fieldset>')).toEqual(['grupo']);
    expect(semDistancia('<fieldset><legend className="t-label">X</legend></fieldset>')).toEqual(['']);
    expect(semDistancia('<fieldset className="contents"><fieldset className="field"><legend>X</legend></fieldset></fieldset>')).toEqual([]);
  });
});
