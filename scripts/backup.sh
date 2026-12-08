#!/usr/bin/env bash
# Backup do Postgres de produção, VALIDADO antes de contar:
#   1. dump no formato custom do pg_dump, feito DENTRO do container do Postgres (mesma versão do servidor);
#   2. restauração num banco descartável (mrouter_validacao) e conferência das contagens contra a origem;
#   3. só então o arquivo entra na pasta, com um manifesto ao lado, e a rotação apaga os antigos.
# Backup que não restaura é descartado e o script sai com erro (o deploy.sh para antes de migrar).
# Com um backup.env, o backup validado também sai cifrado do servidor (scripts/copia-externa.sh). Saída 3: o backup foi
# feito, mas o envio falhou.
#
#   bash scripts/backup.sh                       # um backup agora (o deploy.sh chama antes das migrações)
#   MANTER=14 TETO_GB=5 bash scripts/backup.sh   # rotação: no máximo 14 arquivos E no máximo 5 GB
#
# O dump traz as credenciais das contas CIFRADAS: restaurar em outro servidor exige a MESMA MR_MASTER_KEY.
# Restaurar: bash scripts/restaurar.sh <arquivo> (README.pt-BR.md, "Produção").
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$APP_DIR"
ENV_FILE="${ENV_FILE:-.env.prod}"
DESTINO="${BACKUP_DIR:-$APP_DIR/backups}"
MANTER="${MANTER:-14}"
TETO_GB="${TETO_GB:-5}"
VALIDACAO=mrouter_validacao
# Tabelas que recebem escrita o tempo todo: o dump é um instantâneo e a contagem de agora já é outra. Delas a
# validação exige só que existam e que a restauração não dê erro.
VOLATEIS='^(RequestLog|RequestAttempt|UsageDaily|AuditLog|Session|Verification)$'

[[ -f "$ENV_FILE" ]] || { echo "Falta $APP_DIR/$ENV_FILE (copie de .env.prod.example)." >&2; exit 1; }
# shellcheck source=scripts/compose.sh
source "$APP_DIR/scripts/compose.sh"
pg() { dc exec -T postgres "$@"; }
# Contagem de linhas de todas as tabelas do schema public, uma consulta só: "tabela|linhas", em ordem.
contagens() {
  pg psql -U mrouter -d "$1" -v ON_ERROR_STOP=1 -At -F'|' -c "
    SELECT c.relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', c.relname), false, true, '')))[1]::text
    FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
    WHERE s.nspname = 'public' AND c.relkind = 'r'" | LC_ALL=C sort
}

umask 077
mkdir -p "$DESTINO"
nome="mrouter-backup-$(date -u +%Y%m%d-%H%M%S)"
dump="$DESTINO/$nome.dump"
parcial="$dump.parcial"
# Limpeza da execução que falhar roda SEMPRE: arquivo pela metade e banco de validação não ficam para trás.
limpar() {
  rm -f "$parcial"
  pg dropdb -U mrouter --if-exists "$VALIDACAO" >/dev/null 2>&1 || true
}
trap limpar EXIT

echo "Backup: dump do banco"
pg pg_dump -U mrouter -d mrouter -Fc --no-owner >"$parcial"
[[ -s "$parcial" ]] || { echo "O dump saiu vazio." >&2; exit 1; }
origem="$(contagens mrouter)"

echo "Backup: restauração de teste em $VALIDACAO"
pg dropdb -U mrouter --if-exists "$VALIDACAO" >/dev/null 2>&1
pg createdb -U mrouter "$VALIDACAO"
pg pg_restore -U mrouter -d "$VALIDACAO" --no-owner --exit-on-error <"$parcial"
restaurado="$(contagens "$VALIDACAO")"

# Banco vazio (primeiro deploy) dá lista vazia: a linha em branco não pode virar "tabela ausente".
divergencias="$(LC_ALL=C join -t'|' -a1 -a2 -e AUSENTE -o 0,1.2,2.2 <(printf '%s\n' "$origem" | sed '/^$/d') <(printf '%s\n' "$restaurado" | sed '/^$/d') |
  awk -F'|' -v volateis="$VOLATEIS" '$2 == "AUSENTE" || $3 == "AUSENTE" { print; next } $1 !~ volateis && $2 != $3 { print }')"
if [[ -n "$divergencias" ]]; then
  echo "O backup NÃO confere com o banco (tabela|origem|restaurado):" >&2
  printf '%s\n' "$divergencias" >&2
  echo "Se alguém mexeu na configuração durante o dump, rode de novo." >&2
  exit 1
fi
migracoes="$(pg psql -U mrouter -d "$VALIDACAO" -At -F'|' -c "SELECT count(*), coalesce(max(migration_name), '') FROM _prisma_migrations WHERE finished_at IS NOT NULL" 2>/dev/null || echo '0|')"
versao_pg="$(pg psql -U mrouter -d mrouter -At -c 'SHOW server_version')"
tabelas_json="$(pg psql -U mrouter -d "$VALIDACAO" -At -c "
  SELECT coalesce(json_object_agg(c.relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', c.relname), false, true, '')))[1]::text::bigint ORDER BY c.relname), '{}')
  FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = 'public' AND c.relkind = 'r'")"

mv "$parcial" "$dump"
tamanho="$(wc -c <"$dump" | tr -d ' ')"
soma="$(sha256sum "$dump" | cut -d' ' -f1)"
commit="$(git rev-parse --short HEAD 2>/dev/null || echo '?')"
cat >"$DESTINO/$nome.json" <<JSON
{
  "formatVersion": 1,
  "generatedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "projectSlug": "gabriel-router",
  "appCommit": "$commit",
  "dbType": "postgres",
  "postgresVersion": "$versao_pg",
  "format": "pg_dump custom (-Fc), --no-owner",
  "migrations": { "applied": ${migracoes%%|*}, "last": "${migracoes#*|}" },
  "tables": $tabelas_json,
  "sizeBytes": $tamanho,
  "sha256": "$soma",
  "encryptedFields": true,
  "note": "Credenciais das contas cifradas com a MR_MASTER_KEY do servidor de origem.",
  "validated": "restaurado em banco descartável e conferido em $(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
JSON
echo "Backup validado: $dump ($((tamanho / 1024)) KB)"

# Rotação: só depois de o novo estar validado, e nunca apagando o que acabou de ser feito.
mapfile -t antigos < <(ls -1t "$DESTINO"/mrouter-backup-*.dump 2>/dev/null | tail -n +2)
total="$tamanho"
mantidos=1
teto=$((TETO_GB * 1024 * 1024 * 1024))
for arquivo in "${antigos[@]}"; do
  t="$(wc -c <"$arquivo" | tr -d ' ')"
  if ((mantidos < MANTER && total + t <= teto)); then
    mantidos=$((mantidos + 1))
    total=$((total + t))
  else
    rm -f "$arquivo" "${arquivo%.dump}.json"
    echo "Rotação: apagado $(basename "$arquivo")"
  fi
done
echo "Backups guardados: $mantidos ($((total / 1024 / 1024)) MB de no máximo ${TETO_GB} GB)."

# Cópia fora do servidor, só quando há um backup.env. Falha no envio sai com 3: o backup local existe e vale.
if [[ -f backup.env ]]; then
  ENV_FILE="$ENV_FILE" APP_DIR="$APP_DIR" bash scripts/copia-externa.sh "$dump" || {
    echo "ENVIO FALHOU: a cópia ficou só neste servidor." >&2
    exit 3
  }
fi
