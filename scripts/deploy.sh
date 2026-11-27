#!/usr/bin/env bash
# Deploy do Marreira Router num VPS com Docker Compose, num comando só:
#   ssh -p <porta> <usuario>@<host> "bash /srv/marreira-router/scripts/deploy.sh"
#
# Idempotente. O servidor nunca recebe arquivo do PC: o código vem do git. Passos:
#   1. git fetch + reset para origin/$BRANCH (.env.prod, backups e volumes ficam: estão fora do git);
#   2. build das imagens (app e migrador) — a app antiga segue no ar enquanto isso;
#   3. Postgres no ar e backup VALIDADO (scripts/backup.sh);
#   4. migrações com `prisma migrate deploy`: aplica só as pendentes e FALHA em vez de apagar dado. Se falhar, o
#      deploy para aqui e a versão anterior continua atendendo;
#   5. app nova no ar e health check em /api/health (exige 200).
#
# Variáveis: BRANCH (main), ENV_FILE (.env.prod), APP_DIR (a pasta do repositório), SEM_GIT=1 (pula o passo 1:
# só para testar uma cópia local sem remoto).
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
BRANCH="${BRANCH:-main}"
cd "$APP_DIR"
export ENV_FILE="${ENV_FILE:-.env.prod}"

passo() { printf '\n==> %s\n' "$*"; }
falha() {
  printf '\nDEPLOY FALHOU: %s\n' "$*" >&2
  exit 1
}
[[ -f "$ENV_FILE" ]] || falha "falta $APP_DIR/$ENV_FILE (copie de .env.prod.example e preencha)."
porta="$(grep -E '^MR_PORTA=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '[:space:]' || true)"
APP_PORT="${APP_PORT:-${porta:-20140}}"

# Dois deploys ao mesmo tempo disputariam o build e as migrações.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$APP_DIR/.deploy.lock"
  flock -n 9 || falha "já há um deploy em andamento."
fi

if [[ "${SEM_GIT:-0}" != 1 ]]; then
  passo "Código: origin/$BRANCH"
  git fetch --prune origin "$BRANCH"
  git reset --hard "origin/$BRANCH"
fi
passo "Versão $(git rev-parse --short HEAD 2>/dev/null || echo '?')"
# Só depois do git: o .env.prod pode citar arquivo de compose que acabou de chegar com esta versão.
# shellcheck source=scripts/compose.sh
source "$APP_DIR/scripts/compose.sh"

passo "Imagens (a versão no ar segue atendendo)"
dc --profile ferramentas build app migrar

passo "Postgres"
dc up -d --wait postgres

passo "Backup validado antes das migrações"
bash scripts/backup.sh || falha "o backup não validou; nada foi migrado nem trocado."

passo "Migrações (prisma migrate deploy)"
dc --profile ferramentas run --rm migrar || falha "a migração falhou; o banco não foi apagado e a versão anterior segue no ar. Veja o erro acima."

passo "App nova"
dc up -d --remove-orphans app

passo "Health check em http://127.0.0.1:$APP_PORT/api/health"
for _ in $(seq 1 45); do
  if curl -fsS -m 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; then
    printf '\nDeploy concluído: %s no ar.\n' "$(git rev-parse --short HEAD 2>/dev/null || echo 'versão atual')"
    usuarios="$(dc exec -T postgres psql -U mrouter -d mrouter -At -c 'SELECT count(*) FROM "User"' 2>/dev/null || echo '?')"
    if [[ "$usuarios" == 0 ]]; then
      # O link pronto (com o token no #fragmento) sai do log da app; se ainda não saiu, o comando para buscá-lo.
      link="$(dc logs --no-log-prefix app 2>/dev/null | grep -o 'https://[^ ]*/primeiro-acesso#token=[A-Za-z0-9_-]*' | tail -1 || true)"
      echo "Instância nova, sem proprietário. Abra o link de primeiro acesso (o token já vai nele):"
      echo "  ${link:-(ainda não está no log: cd $APP_DIR && docker compose -f docker-compose.prod.yml --env-file $ENV_FILE logs app | grep 'primeiro acesso')}"
      echo "  Vale até criar o proprietário; um reinício da app gera outro."
    fi
    # Imagens antigas sem nome e cache de build de mais de 7 dias: o disco do VPS não cresce a cada deploy.
    docker image prune -f >/dev/null 2>&1 || true
    docker builder prune -f --filter until=168h >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done
dc logs --tail 80 app >&2 || true
falha "a app não respondeu 200 em /api/health em 90 s."
