// Texto que vira argumento num comando de terminal que a pessoa COPIA do painel (o `curl` do Simulador). O valor vem
// de fora (a simulação viaja na URL): entre aspas duplas, um `$(…)` ou uma crase rodaria ao colar. Aspas simples não
// expandem nada no bash, no zsh e no Git Bash; a única coisa a escapar é a própria aspa simples.

/** `it's` → `'it'\''s'`. Quebra de linha vira espaço: o argumento continua sendo um só, numa linha. */
export function argumentoDeShell(texto: string): string {
  return `'${texto.replace(/[\r\n]+/g, ' ').replaceAll("'", "'\\''")}'`;
}
