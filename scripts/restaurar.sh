#!/usr/bin/env bash
# APAGA o banco em uso e coloca no lugar o de um backup (um .dump ou uma cópia externa .tar.gz.enc). O .env.prod atual
# não é alterado: para as credenciais abrirem, ele precisa ter a MR_MASTER_KEY do servidor de origem.
#   bash scripts/restaurar.sh <arquivo>
set -euo pipefail
origem="${1:-}"
[[ -f "$origem" ]] || { echo "Uso: bash scripts/restaurar.sh <arquivo.dump | arquivo.tar.gz.enc>" >&2; exit 1; }
origem="$(cd "$(dirname "$origem")" && pwd)/$(basename "$origem")"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export ENV_FILE="${ENV_FILE:-.env.prod}"
# shellcheck source=scripts/lib-copia.sh
source scripts/lib-copia.sh
[[ -f "$ENV_FILE" ]] || falha "falta o $ENV_FILE."
# shellcheck source=scripts/compose.sh
source scripts/compose.sh

umask 077
trabalho="$(mktemp -d)"
trap 'rm -rf "$trabalho"' EXIT
dump="$origem"
# Abre antes de tudo: com a senha errada, nada acontece.
if [[ "$origem" == *.enc ]]; then
  abrir_copia "$origem" "$trabalho"
  dump="$trabalho/banco.dump"
  if [[ -f "$trabalho/env.prod" && "$(ler "$trabalho/env.prod" MR_MASTER_KEY)" != "$(ler "$ENV_FILE" MR_MASTER_KEY)" ]]; then
    falha "a MR_MASTER_KEY do $ENV_FILE é diferente da que está na cópia. Use a da cópia (bash scripts/abrir-copia.sh)."
  fi
fi

dc up -d --wait postgres
dc exec -T postgres pg_restore --list <"$dump" >/dev/null || falha "o arquivo não é um dump válido."

echo "Isto APAGA o banco atual. Entra o conteúdo de $(basename "$origem")."
[[ -n "${CONFIRMO_RESTAURAR:-}" ]] || read -r -p "Digite RESTAURAR para continuar: " CONFIRMO_RESTAURAR
[[ "$CONFIRMO_RESTAURAR" == RESTAURAR ]] || falha "cancelado. Nada foi alterado."

# Rede de segurança com o estado atual. Instância recém-instalada, sem conta, não vira backup: ela passaria por "o mais
# recente" e esconderia o que se quer restaurar.
contas="$(dc exec -T postgres psql -U mrouter -d mrouter -At -c 'SELECT count(*) FROM "User"' </dev/null 2>/dev/null || echo 0)"
if [[ "$contas" != 0 ]]; then
  codigo=0
  bash scripts/backup.sh || codigo=$?
  [[ $codigo == 0 || $codigo == 3 ]] || falha "não consegui salvar o estado atual; nada foi alterado."
fi

dc stop app
dc exec -T postgres dropdb -U mrouter --if-exists --force mrouter </dev/null
dc exec -T postgres createdb -U mrouter mrouter </dev/null
dc exec -T postgres pg_restore -U mrouter -d mrouter --no-owner --exit-on-error <"$dump"
dc up -d app
echo "Banco restaurado. Rode bash scripts/deploy.sh para aplicar migrações pendentes."
