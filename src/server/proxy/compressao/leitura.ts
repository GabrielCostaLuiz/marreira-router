// "Isto é leitura de arquivo?" O agente edita a partir do que leu: se o texto chegar a ele diferente do arquivo (JSON sem
// espaço, linha repetida virando contagem), o trecho que ele mandar trocar não casa e a edição falha. Três sinais, e
// qualquer um basta: o nome da ferramenta, o comando que ela rodou, e a numeração de linha na saída. Errar para o lado
// de "é leitura" só deixa de economizar.

/** Nome de ferramenta que lê arquivo, nos clientes conhecidos (Claude Code, Codex, Cursor, Cline, OpenCode, MCP). */
const FERRAMENTA_QUE_LE = /^(?:read|view|cat|open)$|read[_-]?(?:text[_-]?|many[_-]?|multiple[_-]?)?(?:file|notebook|lines|resource)|file[_-]?read|(?:view|open|get|fetch|show)[_-]?(?:file|source|code|document)|str_replace|text_editor|editor|apply_patch|notebook/i;

/** Comando que despeja o conteúdo de um arquivo (Unix, PowerShell). Vale em qualquer posição (`xargs cat`, `-exec cat`). */
const COMANDO_QUE_LE = new Set(['cat', 'bat', 'batcat', 'head', 'tail', 'sed', 'awk', 'gawk', 'nl', 'less', 'tac', 'xxd', 'od', 'get-content', 'gc', 'jq', 'yq']);
/** O `type` do cmd só conta como programa (é palavra comum em busca: `grep type`). */
const COMANDO_QUE_LE_NA_FRENTE = new Set(['type', 'more', 'strings']);
/** `git show HEAD:arquivo`, `git cat-file`, `git blame`: o conteúdo de um arquivo. */
const GIT_QUE_LE = /\bgit\b[^|;&\n]*\b(?:show|cat-file|blame|annotate)\b/i;
/** Script de uma linha que abre arquivo (`python -c "print(open('x').read())"`). */
const SCRIPT_QUE_LE = /\bopen\s*\(|\.read\s*\(|read_text|readfile|file_get_contents|file\.read/i;

/** Quantas linhas cheias se olha, e que fração delas precisa ser numerada. */
const LINHAS_OLHADAS = 40;
const FRACAO_NUMERADA = 0.6;
/** `   12→texto`, `12|texto`, `12: texto`, `12\ttexto`: despejo numerado. Hora (`12:30:45`) não conta. */
const LINHA_NUMERADA = /^\s*\d+(?:→|\||:(?!\d{2}:)|\t| {2})/;

function despejoNumerado(texto: string): boolean {
  let cheias = 0;
  let numeradas = 0;
  let inicio = 0;
  // Com tantas linhas sem número, nem todas as restantes numeradas chegariam à fração: não há o que procurar.
  const semNumeroDemais = LINHAS_OLHADAS * (1 - FRACAO_NUMERADA);
  while (inicio <= texto.length && cheias < LINHAS_OLHADAS && cheias - numeradas <= semNumeroDemais) {
    const fim = texto.indexOf('\n', inicio);
    const linha = texto.slice(inicio, Math.min(fim < 0 ? texto.length : fim, inicio + 200));
    if (linha.trim()) {
      cheias++;
      if (LINHA_NUMERADA.test(linha)) numeradas++;
    }
    if (fim < 0) break;
    inicio = fim + 1;
  }
  return cheias >= 3 && numeradas / cheias >= FRACAO_NUMERADA;
}

/** O que foi rodado, procurado nos campos em que os clientes põem o comando (texto ou lista de argumentos). */
function comandos(argumentos: unknown): string[] {
  if (typeof argumentos === 'string') return [argumentos];
  if (typeof argumentos !== 'object' || argumentos === null) return [];
  const a = argumentos as Record<string, unknown>;
  return ['command', 'cmd', 'commands', 'script', 'code', 'input'].flatMap((campo) => {
    const v = a[campo];
    if (typeof v === 'string') return [v];
    return Array.isArray(v) ? [v.filter((x) => typeof x === 'string').join(' ')] : [];
  });
}

function comandoQueLe(comando: string): boolean {
  if (GIT_QUE_LE.test(comando) || SCRIPT_QUE_LE.test(comando)) return true;
  const programas = (pedaco: string) => pedaco.trim().split(/\s+/).map((p) => p.replace(/^.*[\\/]/, '').replace(/\.exe$/, ''));
  const minusculo = comando.toLowerCase();
  if (minusculo.split(/[|;&\n]+/).some((p) => COMANDO_QUE_LE_NA_FRENTE.has(programas(p)[0] ?? ''))) return true;
  // Aqui as aspas também separam, para pegar o `bash -lc "cat x"`.
  return minusculo.split(/[|;&\n"'`()]+/).some((p) => programas(p).some((palavra) => COMANDO_QUE_LE.has(palavra)));
}

export function leituraDeArquivo(ferramenta: string, argumentos: unknown, texto: string): boolean {
  return FERRAMENTA_QUE_LE.test(ferramenta) || comandos(argumentos).some(comandoQueLe) || despejoNumerado(texto);
}
