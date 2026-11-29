// Guard: texto que a pessoa lê mora no dicionário (`src/i18n/pt/<área>.ts` + `en/`), não solto no componente. Escrito
// direto no `.tsx`, o texto aparece igual nos dois idiomas e ninguém percebe até abrir a tela em inglês.
//
// Pelo AST de todo `.tsx` de `src/app` e `src/components`, conta como texto solto:
//   - texto de JSX (`<p>Salvar</p>`), fora de <code>, <kbd> e <pre>;
//   - literal dentro de `{...}` filho de um elemento (`{enviando ? 'Salvando…' : rotulo}`);
//   - literal num atributo de texto (`aria-label`, `title`, `placeholder`, `alt`, `titulo`, `rotulo`…);
//   - literal em qualquer outro atributo, ou num campo de texto de objeto (`titulo:`, `mensagem:`…), quando parece
//     prosa: começa com maiúscula, tem acento ou reticências;
//   - literal em qualquer outro lugar, quando é claramente prosa: tem acento/reticências, ou começa com maiúscula e
//     tem mais de uma palavra.
//
// As telas que ainda não foram traduzidas estão em `AINDA_EM_PT_BR`. A lista só ENCOLHE: arquivo novo com texto solto
// reprova, e arquivo da lista que já ficou limpo também reprova (até sair dela). A tradução termina quando ela zera.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { textosDaCasca } from './casca';
import { IDIOMAS } from './idioma';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const PASTAS = ['app', 'components'];

/** Telas e componentes ainda escritos em pt-BR (Fase 6 do plano de idiomas). Só sai nome daqui, nunca entra. */
const AINDA_EM_PT_BR: string[] = [
  'app/(login)/callback/page.tsx',
  'app/(painel)/(inicio)/atalhos.tsx',
  'app/(painel)/(inicio)/esqueleto-da-visao-geral.tsx',
  'app/(painel)/(inicio)/mapa-cartao.tsx',
  'app/(painel)/(inicio)/page.tsx',
  'app/(painel)/chaves/(lista)/loading.tsx',
  'app/(painel)/chaves/(lista)/page.tsx',
  'app/(painel)/chaves/[id]/(detalhe)/loading.tsx',
  'app/(painel)/chaves/[id]/(detalhe)/page.tsx',
  'app/(painel)/chaves/[id]/editar/page.tsx',
  'app/(painel)/chaves/acoes-da-chave.tsx',
  'app/(painel)/chaves/esqueleto-do-formulario.tsx',
  'app/(painel)/chaves/formulario.tsx',
  'app/(painel)/combos/(lista)/loading.tsx',
  'app/(painel)/combos/(lista)/page.tsx',
  'app/(painel)/combos/[id]/page.tsx',
  'app/(painel)/combos/construtor.tsx',
  'app/(painel)/combos/esqueleto-do-construtor.tsx',
  'app/(painel)/combos/linha.tsx',
  'app/(painel)/configuracoes/auditoria.tsx',
  'app/(painel)/configuracoes/equipe.tsx',
  'app/(painel)/configuracoes/esqueletos.tsx',
  'app/(painel)/configuracoes/formularios.tsx',
  'app/(painel)/configuracoes/importar.tsx',
  'app/(painel)/configuracoes/loading.tsx',
  'app/(painel)/configuracoes/page.tsx',
  'app/(painel)/endpoint/conteudo.tsx',
  'app/(painel)/integracoes/moldura.tsx',
  'app/(painel)/integracoes/perfil.tsx',
  'app/(painel)/modelos/catalogo.tsx',
  'app/(painel)/modelos/esqueletos.tsx',
  'app/(painel)/modelos/loading.tsx',
  'app/(painel)/modelos/page.tsx',
  'app/(painel)/modelos/virtuais.tsx',
  'app/(painel)/pools/explicacao.tsx',
  'app/(painel)/pools/loading.tsx',
  'app/(painel)/pools/page.tsx',
  'app/(painel)/pools/pools.tsx',
  'app/(painel)/provedores/(lista)/loading.tsx',
  'app/(painel)/provedores/(lista)/page.tsx',
  'app/(painel)/provedores/[id]/ajustes.tsx',
  'app/(painel)/provedores/[id]/contas.tsx',
  'app/(painel)/provedores/[id]/loading.tsx',
  'app/(painel)/provedores/[id]/page.tsx',
  'app/(painel)/provedores/[id]/vozes.tsx',
  'app/(painel)/provedores/buscador-de-modelos.tsx',
  'app/(painel)/provedores/conectar.tsx',
  'app/(painel)/provedores/login.tsx',
  'app/(painel)/regras/loading.tsx',
  'app/(painel)/regras/page.tsx',
  'app/(painel)/regras/regras.tsx',
  'app/(painel)/requisicoes/filtros.tsx',
  'app/(painel)/requisicoes/gaveta.tsx',
  'app/(painel)/requisicoes/loading.tsx',
  'app/(painel)/requisicoes/page.tsx',
  'app/(painel)/saude/loading.tsx',
  'app/(painel)/saude/page.tsx',
  'app/(painel)/seguranca/loading.tsx',
  'app/(painel)/seguranca/painel.tsx',
  'app/(painel)/simulador/conversa.tsx',
  'app/(painel)/simulador/esqueletos.tsx',
  'app/(painel)/simulador/formulario.tsx',
  'app/(painel)/simulador/loading.tsx',
  'app/(painel)/simulador/page.tsx',
  'app/(publico)/layout.tsx',
  'app/(publico)/skill/page.tsx',
  'components/copiar.tsx',
  'components/esqueleto.tsx',
  'components/graficos.tsx',
  'components/mapa-de-rotas.tsx',
  'components/pecas.tsx',
  'components/rastro.tsx',
];

/** Não é texto para traduzir: marca, nome de tecla, formato de exemplo. */
const PERMITIDOS = new Set(['Marreira Router', '%s · Marreira Router', 'Ctrl K', 'Ctrl', 'Esc', 'Enter', 'Tab', 'xxxxx-xxxxx', 'OK', 'API', 'URL', 'ID', 'IP', 'JSON', 'CSV', 'QR']);

const ATRIBUTOS_DE_TEXTO = new Set(['aria-label', 'aria-description', 'aria-placeholder', 'aria-roledescription', 'aria-valuetext', 'title', 'placeholder', 'alt', 'label', 'titulo', 'sobretitulo', 'rotulo', 'descricao', 'mensagem', 'texto', 'dica', 'botao', 'vazio', 'legenda', 'rotuloDoBotao']);
/** Atributos cujo valor é técnico mesmo quando tem espaço ou maiúscula. */
const ATRIBUTOS_TECNICOS = new Set(['className', 'classe', 'class', 'id', 'key', 'href', 'src', 'd', 'viewBox', 'points', 'transform', 'style', 'fill', 'stroke', 'autoComplete', 'pattern', 'accept', 'rel', 'target', 'method', 'encType', 'name', 'type', 'role', 'htmlFor', 'lang', 'dir', 'inputMode', 'preserveAspectRatio', 'dur', 'begin', 'repeatCount', 'value', 'defaultValue', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-current', 'aria-haspopup', 'aria-live', 'nome', 'tipo', 'icone', 'largura', 'altura', 'rotuloId', 'permissao']);
const CAMPOS_DE_TEXTO = new Set(['title', 'titulo', 'sobretitulo', 'rotulo', 'descricao', 'mensagem', 'texto', 'dica', 'botao', 'placeholder', 'label', 'curto', 'vazio', 'exigirMarcacao', 'digitar', 'grupo', 'indisponivel']);
const SEM_TRADUCAO = new Set(['code', 'kbd', 'pre', 'samp', 'var', 'style', 'script']);

const LETRAS = /\p{L}{2,}/u;
const ACENTO = /[^\p{ASCII}]/u;
const MAIUSCULA = /^\p{Lu}/u;
const DUAS_PALAVRAS = /\p{L}{2,}\s+\p{L}{2,}/u;

const limpo = (t: string) => t.replace(/\s+/g, ' ').trim();
/** Tem palavra, e não é marca nem nome de tecla. */
const temTexto = (t: string) => LETRAS.test(t) && !PERMITIDOS.has(limpo(t));
/** Parece prosa: maiúscula no começo, acento ou reticências (identificador, classe e seletor não têm nada disso). */
const pareceProsa = (t: string) => temTexto(t) && (MAIUSCULA.test(limpo(t)) || ACENTO.test(t));
/** Sem contexto nenhum, só o que é claramente prosa: acento, ou frase começando com maiúscula. */
const ehProsa = (t: string) => temTexto(t) && (ACENTO.test(t) || (MAIUSCULA.test(limpo(t)) && DUAS_PALAVRAS.test(t)));

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx$/.test(nome) && !/\.test\.tsx$/.test(nome) ? [caminho] : [];
  });
}

/** O texto fixo de um literal (as partes escritas de um template). null = não é literal de texto. */
function literal(no: ts.Node): string | null {
  if (ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no)) return no.text;
  if (ts.isTemplateExpression(no)) return [no.head.text, ...no.templateSpans.map((s) => s.literal.text)].join(' ');
  return null;
}

const nomeDaTag = (no: ts.JsxElement | ts.JsxSelfClosingElement) => (ts.isJsxElement(no) ? no.openingElement.tagName : no.tagName).getText();

/** Os literais que uma expressão pode virar: o próprio, ou os ramos de `a ? 'x' : 'y'`, `a && 'x'`, `a ?? 'x'`. */
function ramos(no: ts.Node): ts.Node[] {
  if (ts.isParenthesizedExpression(no)) return ramos(no.expression);
  if (ts.isConditionalExpression(no)) return [...ramos(no.whenTrue), ...ramos(no.whenFalse)];
  if (ts.isBinaryExpression(no) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(no.operatorToken.kind)) return [...ramos(no.left), ...ramos(no.right)];
  return [no];
}

export function textosSoltos(caminho: string, fonte: string): string[] {
  const arvore = ts.createSourceFile(caminho, fonte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const achados: string[] = [];
  const vistos = new Set<ts.Node>();
  const anotar = (no: ts.Node, texto: string) => {
    if (vistos.has(no)) return;
    vistos.add(no);
    achados.push(`${arvore.getLineAndCharacterOfPosition(no.getStart()).line + 1}: ${limpo(texto).slice(0, 70)}`);
  };
  const conferir = (expressao: ts.Node, criterio: (t: string) => boolean) => {
    for (const ramo of ramos(expressao)) {
      const texto = literal(ramo);
      if (texto !== null) {
        vistos.add(ramo);
        if (criterio(texto)) {
          vistos.delete(ramo);
          anotar(ramo, texto);
        }
      }
    }
  };

  const olhar = (no: ts.Node): void => {
    // Não é texto de tela: import/export, tipo, diretiva ('use client'), mensagem de erro de programador.
    if (ts.isImportDeclaration(no) || ts.isExportDeclaration(no) || ts.isTypeNode(no) || ts.isTypeAliasDeclaration(no) || ts.isInterfaceDeclaration(no)) return;
    if (ts.isExpressionStatement(no) && ts.isStringLiteral(no.expression)) return;
    if (ts.isNewExpression(no) && /Error$/.test(no.expression.getText())) return;
    if ((ts.isJsxElement(no) || ts.isJsxSelfClosingElement(no)) && SEM_TRADUCAO.has(nomeDaTag(no))) return;

    if (ts.isJsxText(no)) {
      if (temTexto(no.text)) anotar(no, no.text);
      return;
    }
    if (ts.isJsxExpression(no) && no.expression && (ts.isJsxElement(no.parent) || ts.isJsxFragment(no.parent))) conferir(no.expression, temTexto);
    if (ts.isJsxAttribute(no)) {
      const nome = no.name.getText();
      if (ATRIBUTOS_TECNICOS.has(nome) || nome.startsWith('data-') || /^on[A-Z]/.test(nome)) {
        // `data-label` é o nome do campo na lista do que falta preencher: é texto.
        if (nome !== 'data-label') return;
      }
      const valor = no.initializer && ts.isJsxExpression(no.initializer) ? no.initializer.expression : no.initializer;
      if (valor) conferir(valor, ATRIBUTOS_DE_TEXTO.has(nome) || nome === 'data-label' ? temTexto : pareceProsa);
    }
    if (ts.isPropertyAssignment(no) && CAMPOS_DE_TEXTO.has(no.name.getText().replace(/['"]/g, ''))) conferir(no.initializer, pareceProsa);
    const texto = literal(no);
    if (texto !== null && !vistos.has(no) && ehProsa(texto)) anotar(no, texto);
    ts.forEachChild(no, olhar);
  };
  olhar(arvore);
  return achados;
}

const fontes = PASTAS.flatMap((p) => arquivos(join(SRC, p))).map((caminho) => ({ arquivo: relative(SRC, caminho).replaceAll('\\', '/'), texto: readFileSync(caminho, 'utf8') }));
const comTexto = new Map(fontes.map((f) => [f.arquivo, textosSoltos(f.arquivo, f.texto)] as const).filter(([, achados]) => achados.length > 0));

describe('texto de tela mora no dicionário', () => {
  it('encontra os componentes', () => {
    expect(fontes.length).toBeGreaterThan(80);
    expect(fontes.map((f) => f.arquivo)).toContain('components/casca/casca.tsx');
  });

  it('arquivo fora da lista não tem texto solto', () => {
    const novos = [...comTexto].filter(([arquivo]) => !AINDA_EM_PT_BR.includes(arquivo)).map(([arquivo, achados]) => `${arquivo}\n    ${achados.slice(0, 6).join('\n    ')}`);
    expect(novos, 'passe o texto para src/i18n/pt/<área>.ts (e en/) e leia com useTextos() ou textosDe()').toEqual([]);
  });

  it('a lista não guarda arquivo que já foi traduzido (ou que sumiu)', () => {
    expect(AINDA_EM_PT_BR.filter((arquivo) => !comTexto.has(arquivo))).toEqual([]);
    expect([...AINDA_EM_PT_BR].sort()).toEqual(AINDA_EM_PT_BR);
  });

  // O guard nas duas direções: pega o texto solto, e não reprova o que é técnico.
  it('pega texto em JSX, em atributo, em ternário e em campo de objeto', () => {
    const achou = (fonte: string) => textosSoltos('x.tsx', fonte).length;
    expect(achou('const a = <p>Salvar</p>;')).toBe(1);
    expect(achou('const a = <button aria-label="Fechar" />;')).toBe(1);
    expect(achou("const a = <span>{enviando ? 'Salvando…' : rotulo}</span>;")).toBe(1);
    expect(achou("const a = <input placeholder={ok ? 'nome' : 'apelido'} />;")).toBe(2);
    expect(achou("mostrar({ ok: false, titulo: 'Erro', mensagem: texto });")).toBe(1);
    expect(achou('const a = <Rodape rotulo="Salvar" />;')).toBe(1);
    expect(achou("avisar('Endereço da API copiado.');")).toBe(1);
    expect(achou('const a = `Faltam ${n} campos`;')).toBe(1);
    expect(achou('const a = <input data-label="Senha" />;')).toBe(1);
  });

  it('não reprova classe, ícone, seletor, tecla, código nem texto que vem do dicionário', () => {
    const achou = (fonte: string) => textosSoltos('x.tsx', fonte);
    expect(achou('const a = <div className="btn btn--primary" id="Topo" />;')).toEqual([]);
    expect(achou('const a = <Icone nome="check" />;')).toEqual([]);
    expect(achou("el.querySelectorAll('input, select, textarea'); el.closest('.field');")).toEqual([]);
    expect(achou('const a = <kbd>Ctrl K</kbd>;')).toEqual([]);
    expect(achou('const a = <code>pnpm senha:redefinir</code>;')).toEqual([]);
    expect(achou('const a = <p>{t.titulo}</p>;')).toEqual([]);
    expect(achou('const a = <p>{t.falta(n)} · v{versao}</p>;')).toEqual([]);
    expect(achou("'use client';\nimport { x } from 'Modulo Com Maiuscula';")).toEqual([]);
    expect(achou("throw new Error('Tela desconhecida: não existe');")).toEqual([]);
    expect(achou('document.cookie = `${nome}=${v}; path=/; samesite=lax`;')).toEqual([]);
    expect(achou('const a = <strong>Marreira Router</strong>;')).toEqual([]);
  });
});

describe('dicionário', () => {
  it('toda tela e toda área da navegação têm nome nos dois idiomas', () => {
    for (const idioma of IDIOMAS) {
      expect(Object.values(textosDaCasca[idioma].telas).every((nome) => nome.trim().length > 0)).toBe(true);
      expect(Object.keys(textosDaCasca[idioma].telas)).toEqual(Object.keys(textosDaCasca['pt-BR'].telas));
    }
  });
});
