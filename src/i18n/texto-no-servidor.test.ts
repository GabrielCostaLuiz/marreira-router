// Guard: o texto que o servidor, o motor e os adaptadores escrevem para alguém ler também mora no dicionário. O gêmeo do
// `texto-solto.test.ts` (que olha os componentes): aqui o sinal é o acento, porque a frase em português quase sempre tem
// um e o identificador nunca tem. Fica de fora o que é para quem opera ou programa: log, `new Error(...)`, e o que está
// em `DADOS` com o motivo.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const PASTAS = ['app', 'engine', 'lib', 'server', 'upstream', 'components'];

/** Texto que é dado gravado ou identificador: não muda com o idioma. */
const DADOS: Record<string, string> = {
  'server/importar/nove-router.ts': 'a identificação "chave …1234" é gravada na conta e comparada ao reimportar',
  'server/painel/provedores.ts': 'idem: a identificação da conta',
};

/** Exemplo de chave de API: igual nos dois idiomas. */
const PERMITIDOS = new Set(['mr_live_…']);
const ACENTO = /[áéíóúâêôãõçàÁÉÍÓÚÂÊÔÃÕÇÀ]|…|“|”/;

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === 'teste' ? [] : arquivos(caminho);
    return /\.ts$/.test(nome) && !/\.(test|d)\.ts$/.test(nome) ? [caminho] : [];
  });
}

export function textosNoCodigo(caminho: string, fonte: string): string[] {
  const arvore = ts.createSourceFile(caminho, fonte, ts.ScriptTarget.Latest, true);
  const achados: string[] = [];
  const olhar = (no: ts.Node): void => {
    if (ts.isImportDeclaration(no) || ts.isTypeNode(no)) return;
    if (ts.isNewExpression(no) && /Error$/.test(no.expression.getText())) return;
    // Log: `log.info({…}, 'mensagem')`.
    if (ts.isCallExpression(no) && /(^|\.)log\w*\.(trace|debug|info|warn|error|fatal)$/.test(no.expression.getText())) return;
    const texto =
      ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no) ? no.text : ts.isTemplateExpression(no) ? [no.head.text, ...no.templateSpans.map((s) => s.literal.text)].join(' ') : null;
    if (texto !== null && !PERMITIDOS.has(texto) && ACENTO.test(texto) && /\p{L}{2,}/u.test(texto)) achados.push(`${arvore.getLineAndCharacterOfPosition(no.getStart()).line + 1}: ${texto.replace(/\s+/g, ' ').trim().slice(0, 80)}`);
    ts.forEachChild(no, olhar);
  };
  olhar(arvore);
  return achados;
}

const fontes = PASTAS.flatMap((p) => arquivos(join(SRC, p))).map((caminho) => ({ arquivo: relative(SRC, caminho).replaceAll('\\', '/'), texto: readFileSync(caminho, 'utf8') }));
const comTexto = new Map(fontes.map((f) => [f.arquivo, textosNoCodigo(f.arquivo, f.texto)] as const).filter(([, achados]) => achados.length > 0));

describe('texto do servidor mora no dicionário', () => {
  it('encontra o motor e o proxy', () => {
    expect(fontes.map((f) => f.arquivo)).toEqual(expect.arrayContaining(['engine/planejar.ts', 'server/proxy/executor.ts', 'upstream/elevenlabs.ts']));
  });

  it('nenhum arquivo escreve frase em português solta', () => {
    const soltos = [...comTexto].filter(([arquivo]) => !Object.hasOwn(DADOS, arquivo)).map(([arquivo, achados]) => `${arquivo}\n    ${achados.slice(0, 6).join('\n    ')}`);
    expect(soltos, 'passe o texto para src/i18n/pt/<área>.ts (e en/)').toEqual([]);
  });

  it('a lista de dados não guarda arquivo que já não precisa', () => {
    expect(Object.keys(DADOS).filter((arquivo) => !comTexto.has(arquivo))).toEqual([]);
  });

  it('pega frase em literal e em template; deixa passar log, erro de programador e identificador', () => {
    const achou = (fonte: string) => textosNoCodigo('x.ts', fonte).length;
    expect(achou("fora('não serve');")).toBe(1);
    expect(achou('const a = `Conta ${x} já existe`;')).toBe(1);
    expect(achou("log.warn({ id }, 'não foi possível gravar');")).toBe(0);
    expect(achou("throw new Error('tela que não existe');")).toBe(0);
    expect(achou("const a = 'sem_rota';")).toBe(0);
  });
});
