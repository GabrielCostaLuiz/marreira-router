# shellcheck shell=bash
# O `docker compose` da produção, para o scripts/deploy.sh e o scripts/backup.sh: o docker-compose.prod.yml e, se o
# .env.prod pedir, os arquivos extras do servidor (MR_COMPOSE_EXTRA, separados por espaço; ex.: o
# docker-compose.edge.yml do Traefik do servidor). Espera ENV_FILE definido e o diretório atual na raiz do repositório.
ARQUIVOS_DO_COMPOSE=(-f docker-compose.prod.yml)
for extra in $(grep -E '^MR_COMPOSE_EXTRA=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d "\"'" || true); do
  [[ -f "$extra" ]] || {
    echo "MR_COMPOSE_EXTRA cita $extra, que não existe em $(pwd)." >&2
    exit 1
  }
  ARQUIVOS_DO_COMPOSE+=(-f "$extra")
done
dc() { docker compose "${ARQUIVOS_DO_COMPOSE[@]}" --env-file "$ENV_FILE" "$@"; }
