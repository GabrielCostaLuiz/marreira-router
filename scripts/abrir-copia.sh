#!/usr/bin/env bash
# Decifra uma cópia externa numa pasta nova, sem tocar no banco. É assim que se recupera o .env.prod num servidor novo.
#   bash scripts/abrir-copia.sh <mrouter-copia-...tar.gz.enc> <pasta-nova>
set -euo pipefail
arquivo="${1:-}"
pasta="${2:-}"
[[ -f "$arquivo" && -n "$pasta" ]] || { echo "Uso: bash scripts/abrir-copia.sh <arquivo.tar.gz.enc> <pasta-nova>" >&2; exit 1; }
arquivo="$(cd "$(dirname "$arquivo")" && pwd)/$(basename "$arquivo")"
[[ ! -e "$pasta" ]] || { echo "A pasta '$pasta' já existe. Escolha outra." >&2; exit 1; }
umask 077
mkdir -p "$pasta"
pasta="$(cd "$pasta" && pwd)"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/lib-copia.sh
source scripts/lib-copia.sh
abrir_copia "$arquivo" "$pasta"
echo "Aberta em $pasta: banco.dump, manifesto.json e env.prod. Apague a pasta depois de usar."
