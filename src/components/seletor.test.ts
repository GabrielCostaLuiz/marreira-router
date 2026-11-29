// Guard: lista de opções no painel é o NOSSO dropdown (`components/seletor.tsx`). O <select> nativo abre a lista do
// sistema (outra fonte, outro tema, sem busca, sem o motivo da opção desabilitada) e o <datalist> some no celular e
// não mostra de onde vem cada sugestão. Falha o CI em qualquer um deles.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const SELETOR = 'components/seletor.tsx';

const REGRAS: { nome: string; padrao: RegExp }[] = [
  { nome: 'select-nativo', padrao: /<select[\s>/]/ },
  { nome: 'optgroup-nativo', padrao: /<optgroup[\s>/]/ },
  { nome: 'datalist', padrao: /<datalist[\s>/]/ },
  // O atributo que liga um <input> a um <datalist>.
  { nome: 'input-com-list', padrao: /\slist=/ },
];

/** Exceções por `arquivo::regra`, sempre com o motivo. Dispensa que já não acontece reprova. */
const DISPENSAS: Record<string, string> = {};

const semComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

export function violacoes(caminho: string, texto: string): string[] {
  const codigo = semComentarios(texto);
  return REGRAS.filter((r) => r.padrao.test(codigo)).map((r) => `${caminho}::${r.nome}`);
}

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : arquivos(caminho);
    return /\.tsx$/.test(nome) && !/\.test\.tsx$/.test(nome) ? [caminho] : [];
  });
}

describe('lista de opções só pelo Seletor', () => {
  const fontes = arquivos(SRC).map((c) => ({ caminho: relative(SRC, c).replaceAll('\\', '/'), texto: readFileSync(c, 'utf8') }));
  const achadas = fontes.flatMap((f) => violacoes(f.caminho, f.texto));

  it('varre a interface (e acha o seletor, que também não usa o nativo)', () => {
    expect(fontes.map((f) => f.caminho)).toContain(SELETOR);
    expect(fontes.length).toBeGreaterThan(80);
  });

  it('nenhum <select>, <optgroup> ou <datalist> nas telas', () => {
    expect(achadas.filter((v) => !(v in DISPENSAS)), 'use <Seletor> (ou <SeletorDeModelo>) de src/components/').toEqual([]);
  });

  it('nenhuma dispensa velha', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !achadas.includes(d))).toEqual([]);
  });

  it('o guard pega a violação de mentira e deixa passar o que só parece', () => {
    expect(violacoes('x.tsx', 'return <select className="select" value={v} />;')).toEqual(['x.tsx::select-nativo']);
    expect(violacoes('x.tsx', 'return <select>\n<option>a</option>\n</select>;')).toEqual(['x.tsx::select-nativo']);
    expect(violacoes('x.tsx', 'return <optgroup label="Brasil" />;')).toEqual(['x.tsx::optgroup-nativo']);
    expect(violacoes('x.tsx', 'return (<><input list="modelos" /><datalist id="modelos" /></>);')).toEqual(['x.tsx::datalist', 'x.tsx::input-com-list']);
    expect(violacoes('x.tsx', 'return <input\n  list={id}\n/>;')).toEqual(['x.tsx::input-com-list']);
    // Comentário que cita o nativo, o nosso componente e nomes que só contêm as palavras.
    expect(violacoes('x.tsx', '// troca o <select> nativo\n/* e o <datalist> */ const ok = 1;')).toEqual([]);
    expect(violacoes('x.tsx', 'return <Seletor opcoes={lista} /> ?? <SeletorDeModelo fontes={f} />;')).toEqual([]);
    expect(violacoes('x.tsx', 'const whitelist=1; const selecionada = lista.find(Boolean);')).toEqual([]);
  });
});
