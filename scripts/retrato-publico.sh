#!/usr/bin/env bash
# Monta o RETRATO PÚBLICO: os arquivos do commit atual num repositório git novo, com um commit só. Fica de fora o histórico
# (que tem dados de servidor de antes da limpeza) e o que é nota interna (.claude/, CLAUDE.md, AGENTS.md e este script).
#
#   bash scripts/retrato-publico.sh <pasta-de-destino>
#
# NÃO publica nada: confere se sobrou segredo ou dado pessoal e mostra o comando para publicar. Falha se achar algo.
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
destino="${1:?informe a pasta de destino (não pode existir)}"
cd "$raiz"
[[ -z "$(git status --porcelain)" ]] || { echo "Há mudança por commitar: o retrato sai do commit, não da pasta." >&2; exit 1; }
[[ ! -e "$destino" ]] || { echo "$destino já existe." >&2; exit 1; }

mkdir -p "$destino"
git archive HEAD | tar -x -C "$destino"
rm -rf "$destino/.claude" "$destino/CLAUDE.md" "$destino/AGENTS.md" "$destino/scripts/retrato-publico.sh"
cd "$destino"

# O vendor é código de terceiro, com exemplos próprios de chave e endereço.
procurar() { grep -rnIE "$1" . --exclude-dir=.git --exclude-dir=vendor --exclude-dir=node_modules --exclude=pnpm-lock.yaml 2>/dev/null || true; }
achados="$(
  procurar '-----BEGIN [A-Z ]*PRIVATE KEY'
  procurar '(sk-ant-[A-Za-z0-9-]{20}|sk-proj-[A-Za-z0-9_-]{20}|gh[pousr]_[A-Za-z0-9]{30}|AKIA[0-9A-Z]{16}|mr_live_[A-Za-z0-9]{30})' | grep -vE 'mr_live_A{30}' || true  # só letras A: chave fictícia de teste
  procurar 'ssh -p [0-9]{2,5} [a-z]+@[0-9]'
  procurar '[A-Za-z]:\\\\?Users\\\\?[a-z]'
  # E-mail que não é de exemplo.
  procurar '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(com|br|dev|net|org|io)(\.br)?\b' |
    grep -viE '@([a-z0-9-]+\.)*(exemplo|example)\.|@[a-z]{1,2}\.(com|br)|noreply@|git@github\.com' || true
)"
if [[ -n "$achados" ]]; then
  printf '%s\n' "$achados" | cut -c1-200
  printf '\nSobrou o que parece segredo ou dado pessoal (acima). Nada foi commitado em %s.\n' "$destino" >&2
  exit 1
fi

git init -q -b main
git add -A
git commit -q -m "Marreira Router $(grep -m1 '"version"' package.json | cut -d'"' -f4)"
cat <<FIM

Retrato pronto em $(pwd): $(git ls-files | wc -l | tr -d ' ') arquivos, 1 commit, nada publicado.

Para publicar (um repositório novo; o atual continua privado):
  cd "$(pwd)"
  gh repo create <dono>/<nome> --public --source . --push
Depois, em Settings → Security, ligue o "Private vulnerability reporting" (o SECURITY.md aponta para ele).
FIM
