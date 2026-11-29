#!/usr/bin/env bash
# Redefine a senha de uma conta do painel NO SERVIDOR com Docker (sem servidor de e-mail, a recuperação é local):
#   bash scripts/redefinir-senha.sh voce@exemplo.com
#
# Pergunta a senha nova (ou a lê de NOVA_SENHA), destrava a conta e encerra as sessões abertas dela. A senha vai pelo
# ambiente do container, nunca por argumento. Em desenvolvimento, sem Docker: `pnpm senha:redefinir`.
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$APP_DIR"
export ENV_FILE="${ENV_FILE:-.env.prod}"
[[ -f "$ENV_FILE" ]] || { echo "Falta $APP_DIR/$ENV_FILE." >&2; exit 1; }
email="${1:-}"
[[ -n "$email" ]] || { echo "Uso / usage: bash scripts/redefinir-senha.sh voce@exemplo.com" >&2; exit 1; }
# shellcheck source=scripts/compose.sh
source "$APP_DIR/scripts/compose.sh"

if [[ -z "${NOVA_SENHA:-}" ]]; then
  read -rsp 'Senha nova / new password: ' NOVA_SENHA
  echo
fi
export NOVA_SENHA
dc --profile ferramentas run --rm -e NOVA_SENHA senha --email "$email"
