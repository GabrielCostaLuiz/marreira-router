#!/usr/bin/env bash
# Resume o log do medir-saude.sh: total de sondas, as que falharam, as mais lentas e, se vier a hora da troca, quantas
# caíram na janela dela (30 s antes a 60 s depois de a app nova subir). Fora da janela, a falha costuma ser do build.
# Uso: resumir-medicao.sh <log> [hora UTC da troca: HH:MM:SS ou o StartedAt do docker inspect]
set -euo pipefail
log="${1:?informe o log do medidor}"
troca="${2:-}"
troca="${troca#*T}"
troca="${troca%%.*}"
troca="${troca%Z}"

total=$(wc -l < "$log" | tr -d ' ')
falhas=$(awk '$2 != "200"' "$log" | wc -l | tr -d ' ')
echo "Sondas: $total · falhas: $falhas ($(head -1 "$log" | cut -d' ' -f1) a $(tail -1 "$log" | cut -d' ' -f1) UTC)"
awk '$2 != "200" { printf "  %s  %s em %s s\n", $1, $2, $3 }' "$log"
echo "Mais lentas:"
sort -k3 -g -r "$log" | head -3 | sed 's/^/  /'

if [[ -n "$troca" ]]; then
  awk -v troca="$troca" '
    function seg(h,   p) { split(h, p, ":"); return p[1] * 3600 + p[2] * 60 + int(p[3]) }
    BEGIN { t = seg(troca) }
    { s = seg($1) - t; if (s >= -30 && s <= 60) { n++; if ($2 != "200") f++ } }
    END { printf "Na troca (%s UTC, de -30 s a +60 s): %d sondas, %d falhas\n", troca, n, f + 0 }
  ' "$log"
fi
