#!/usr/bin/env bash
# Leva um backup já validado para fora do servidor: um arquivo cifrado com o dump, o manifesto e o .env.prod (é nele que
# está a MR_MASTER_KEY, sem a qual as credenciais das contas não abrem). O scripts/backup.sh chama este script quando
# existe um backup.env (veja backup.env.example).
#   bash scripts/copia-externa.sh backups/mrouter-backup-<data>.dump
set -euo pipefail
origem="${1:-}"
[[ -f "$origem" ]] || { echo "Uso: bash scripts/copia-externa.sh <arquivo.dump>" >&2; exit 1; }
origem="$(cd "$(dirname "$origem")" && pwd)/$(basename "$origem")"
cd "${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
ENV_FILE="${ENV_FILE:-.env.prod}"
# shellcheck source=scripts/lib-copia.sh
source scripts/lib-copia.sh

destino="$(valor RCLONE_REMOTE)"
if [[ -z "$destino" ]]; then
  echo "AVISO: o backup ficou só neste servidor (RCLONE_REMOTE vazio no backup.env)."
  exit 0
fi
configuracao="$(valor RCLONE_CONFIG_FILE)"
[[ -f "$configuracao" ]] || falha "RCLONE_CONFIG_FILE não aponta para um arquivo."
senha="$(senha_da_copia)"
[[ -n "$senha" ]] || falha "BACKUP_PASSPHRASE vazia no backup.env."

umask 077
trabalho="$(mktemp -d)"
trap 'rm -rf "$trabalho"' EXIT
mkdir "$trabalho/dentro" "$trabalho/fora"
cp "$origem" "$trabalho/dentro/banco.dump"
[[ ! -f "${origem%.dump}.json" ]] || cp "${origem%.dump}.json" "$trabalho/dentro/manifesto.json"
cp "$ENV_FILE" "$trabalho/dentro/env.prod"
nome="mrouter-copia-$(date -u +%Y%m%d-%H%M%S).tar.gz.enc"
tar -C "$trabalho/dentro" -czf - . |
  BACKUP_PASSPHRASE="$senha" openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE >"$trabalho/fora/$nome"

# Com teto de recursos, para não disputar o servidor.
rclone() {
  docker run --rm --memory 256m --cpus 0.5 \
    -v "$configuracao:/config/rclone/rclone.conf:ro" \
    -v "$trabalho/fora:/copia:ro" \
    rclone/rclone:1 "$@" --s3-no-check-bucket </dev/null
}
rclone copy "/copia/$nome" "$destino"
echo "Cópia externa enviada: $destino/$nome"

# Cópias externas antigas saem sozinhas. Só os arquivos deste projeto, só nesta pasta.
dias="$(valor BACKUP_REMOTE_KEEP_DAYS)"
dias="${dias:-30}"
if [[ "$dias" =~ ^[0-9]+$ && "$dias" -gt 0 ]]; then
  rclone delete "$destino" --min-age "${dias}d" --max-depth 1 --include "mrouter-copia-*.tar.gz.enc" ||
    echo "AVISO: não consegui apagar as cópias externas antigas." >&2
fi
