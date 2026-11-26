// Guard: toda pergunta e todo resultado passam pelo NOSSO diálogo (`components/dialogo.tsx`, `<dialog>` nativo com
// showModal, trava de rolagem com contador). `confirm()`/`alert()`/`prompt()` do navegador não dizem o que vai
// acontecer e, no celular, aparecem longe do dedo; um `<dialog>` escrito à mão esquece a trava ou abre não-modal
// (atributo `open`). Falha o CI em qualquer um deles fora do lugar.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const DIALOGO = 'components/dialogo.tsx';

const REGRAS: { nome: string; padrao: RegExp; permitidoEm?: string }[] = [
  { nome: 'confirm-do-navegador', padrao: /\bconfirm\s*\(/ },
  { nome: 'alert-do-navegador', padrao: /\balert\s*\(/ },
  { nome: 'prompt-do-navegador', padrao: /\bprompt\s*\(/ },
  { nome: 'dialog-a-mao', padrao: /<dialog[\s>]/, permitidoEm: DIALOGO },
  { nome: 'showModal-a-mao', padrao: /\.showModal\s*\(/, permitidoEm: DIALOGO },
];

/** Exceções por `arquivo::regra`, sempre com o motivo. Dispensa que já não acontece reprova (a migração acabou). */
const DISPENSAS: Record<string, string> = {};

const semComentarios = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

export function violacoes(caminho: string, texto: string): string[] {
  const codigo = semComentarios(texto);
  return REGRAS.filter((r) => r.permitidoEm !== caminho && r.padrao.test(codigo)).map((r) => `${caminho}::${r.nome}`);
}

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'generated' ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe('padrão de modais', () => {
  const fontes = arquivos(SRC).map((c) => ({ caminho: relative(SRC, c).replaceAll('\\', '/'), texto: readFileSync(c, 'utf8') }));
  const achadas = fontes.flatMap((f) => violacoes(f.caminho, f.texto));

  it('varre a interface (e acha o diálogo que é a exceção)', () => {
    expect(fontes.map((f) => f.caminho)).toContain(DIALOGO);
    expect(fontes.length).toBeGreaterThan(20);
  });

  it('nada de confirm/alert/prompt do navegador, nem <dialog> fora do Dialogo', () => {
    expect(achadas.filter((v) => !(v in DISPENSAS))).toEqual([]);
  });

  it('nenhuma dispensa velha', () => {
    expect(Object.keys(DISPENSAS).filter((d) => !achadas.includes(d))).toEqual([]);
  });

  it('o guard pega a violação de mentira e deixa passar o comentário que cita o padrão', () => {
    expect(violacoes('x.tsx', 'if (confirm("Apagar?")) apagar();')).toEqual(['x.tsx::confirm-do-navegador']);
    expect(violacoes('x.tsx', 'window.alert ("ok")')).toEqual(['x.tsx::alert-do-navegador']);
    expect(violacoes('x.tsx', 'return <dialog open>oi</dialog>;')).toEqual(['x.tsx::dialog-a-mao']);
    expect(violacoes('x.tsx', 'ref.current?.showModal();')).toEqual(['x.tsx::showModal-a-mao']);
    expect(violacoes(DIALOGO, 'ref.current?.showModal(); return <dialog ref={ref} />;')).toEqual([]);
    expect(violacoes('x.tsx', '// nunca confirm() aqui\n/* nem alert() */ const ok = 1;')).toEqual([]);
    expect(violacoes('x.tsx', 'setConfirmarSaida(true); confirmarQr(codigo);')).toEqual([]);
    expect(violacoes('x.tsx', 'const url = "http://exemplo.com"; alert(1);')).toEqual(['x.tsx::alert-do-navegador']);
  });
});
