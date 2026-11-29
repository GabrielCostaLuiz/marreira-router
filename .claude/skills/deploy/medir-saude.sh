#!/usr/bin/env bash
# Mede o /api/health de fora a cada 0,5 s, com hora UTC (a mesma do Traefik e do Docker no servidor), até existir o
# arquivo de parada ou passar 20 min. Uma linha por sonda: "HH:MM:SS.mmm <status> <segundos>"; 000 = sem resposta em 5 s.
# Uso: medir-saude.sh <log> <arquivo-de-parada> <url do /api/health>
set -uo pipefail
saida="${1:?informe o arquivo de log}"
parar="${2:?informe o arquivo de parada}"
url="${3:?informe o endereço do /api/health}"
rm -f "$parar"
: > "$saida"
fim=$(( $(date +%s) + 1200 ))
while [[ ! -f "$parar" && $(date +%s) -lt $fim ]]; do
  t=$(date -u +%H:%M:%S.%3N)
  r=$(curl -s -o /dev/null -w '%{http_code} %{time_total}' --max-time 5 "$url" 2>/dev/null)
  echo "$t ${r:-000 erro}" >> "$saida"
  sleep 0.5
done
