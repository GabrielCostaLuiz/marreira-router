#!/usr/bin/env bash
# Deploy do Gabriel Router num VPS com Docker Compose, num comando só:
#   ssh -p <porta> <usuario>@<host> "bash /srv/gabriel-router/scripts/deploy.sh"
#
# Idempotente. O servidor nunca recebe arquivo do PC: o código vem do git. Passos:
#   1. git fetch + reset para origin/$BRANCH (.env.prod, backups e volumes ficam: estão fora do git);
#   2. build das imagens (app e migrador) — a app antiga segue no ar enquanto isso;
#   3. Postgres no ar e backup VALIDADO (scripts/backup.sh);
#   4. migrações com `prisma migrate deploy`: aplica só as pendentes e FALHA em vez de apagar dado. Se falhar, o
#      deploy para aqui e a versão anterior continua atendendo;
#   5. app nova no ar e health check em /api/health (exige 200).
#
# Sem queda quando a app atende pelo Traefik da rede edge (docker-compose.edge.yml no MR_COMPOSE_EXTRA): antes
# do passo 5 a versão nova sobe como `ponte`, com o mesmo nome na rede, e o Traefik passa a mandar para as duas. A app
# antiga sai (termina os streams em curso; conexão nova cai na ponte), a nova sobe no lugar dela, e só então a ponte
# sai. Sem o edge (proxy reverso pela porta do host), o passo 5 troca direto, com a queda de alguns segundos.
#
# Variáveis: BRANCH (gabriel-router), ENV_FILE (.env.prod), APP_DIR (a pasta do repositório), SEM_GIT=1 (pula o passo 1:
# só para testar uma cópia local sem remoto), MR_SEM_PODA=0 (no fim, poda imagem órfã e cache de build
# da máquina INTEIRA; desligado por padrão, porque o servidor pode ter projetos de outras pessoas),
# MR_CACHE_LIMITE (teto do cache do construtor deste projeto ao fim do deploy, padrão 5GB; vazio não mexe),
# MR_BUILDER, MR_BUILD_CPUS e MR_BUILD_MEMORY (o construtor próprio e seus tetos).
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
BRANCH="${BRANCH:-gabriel-router}"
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

# As imagens de agora (só as deste projeto), para apagar as antigas depois que as novas subirem.
antigas=()
for nome in app migrador; do
  id="$(docker image inspect --format '{{.Id}}' "${COMPOSE_PROJECT_NAME:-mrouter}-$nome:latest" 2>/dev/null || true)"
  [[ -z "$id" ]] || antigas+=("$id")
done

# Construtor próprio: o cache de construção do router fica separado do resto do servidor, e a limpeza
# no fim mexe só nele. O build tem teto de memória e CPU e prioridade baixa. Sem como criar o
# construtor, o build usa o padrão da máquina, e aí nenhum cache é apagado.
construtor="${MR_BUILDER:-mrouter-builder}"
construtor_proprio=0
nucleos="$(nproc 2>/dev/null || echo 2)"
cpus="${MR_BUILD_CPUS:-$((nucleos > 1 ? nucleos - 1 : 1))}"
memoria="${MR_BUILD_MEMORY:-4g}"
if docker buildx inspect "$construtor" >/dev/null 2>&1 ||
  docker buildx create --name "$construtor" --driver docker-container \
    --driver-opt "memory=$memoria" --driver-opt "memory-swap=$memoria" \
    --driver-opt "cpu-period=100000" --driver-opt "cpu-quota=$((cpus * 100000))" \
    --driver-opt "cpu-shares=256" >/dev/null; then
  construtor_proprio=1
  export BUILDX_BUILDER="$construtor"
  trap 'docker buildx stop "$construtor" >/dev/null 2>&1 || true' EXIT
else
  echo "AVISO: não consegui criar o construtor $construtor; o build usa o padrão e o cache não será limitado."
fi

passo "Imagens (a versão no ar segue atendendo)"
dc --profile ferramentas build app migrar

passo "Postgres"
dc up -d --wait postgres

passo "Backup validado antes das migrações"
codigo=0
bash scripts/backup.sh || codigo=$?
case $codigo in
  0) ;;
  3) echo "AVISO: o backup foi validado, mas não saiu do servidor. O deploy continua." ;;
  *) falha "o backup não validou; nada foi migrado nem trocado." ;;
esac

passo "Migrações (prisma migrate deploy)"
dc --profile ferramentas run --rm migrar || falha "a migração falhou; o banco não foi apagado e a versão anterior segue no ar. Veja o erro acima."

sem_queda=0
[[ " ${ARQUIVOS_DO_COMPOSE[*]} " == *" docker-compose.edge.yml "* ]] && sem_queda=1

saude_da_ponte() { docker inspect -f '{{.State.Health.Status}}' "$(dc --profile ponte ps -q ponte)" 2>/dev/null || echo ausente; }
if [[ "$sem_queda" == 1 ]]; then
  passo "Ponte: a versão nova atende junto com a antiga"
  dc --profile ponte up -d --no-deps --force-recreate ponte
  for _ in $(seq 1 60); do
    [[ "$(saude_da_ponte)" == healthy ]] && break
    sleep 2
  done
  if [[ "$(saude_da_ponte)" != healthy ]]; then
    dc --profile ponte logs --tail 80 ponte >&2 || true
    dc --profile ponte rm -sf ponte >/dev/null 2>&1 || true
    falha "a versão nova não ficou saudável na ponte em 120 s; a antiga segue no ar sem ter sido tocada."
  fi
fi

passo "App nova"
if [[ "$sem_queda" == 1 ]]; then
  # Sem --remove-orphans: a ponte (perfil) seguiria de pé, mas não é hora de mexer em mais nada.
  dc up -d --no-deps app
else
  dc up -d --remove-orphans app
fi

passo "Health check em http://127.0.0.1:$APP_PORT/api/health"
for _ in $(seq 1 45); do
  if curl -fsS -m 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; then
    if [[ "$sem_queda" == 1 ]]; then
      passo "Ponte sai (termina o que estiver atendendo)"
      dc --profile ponte stop ponte >/dev/null 2>&1 || true
      dc --profile ponte rm -f ponte >/dev/null 2>&1 || true
    fi
    printf '\nDeploy concluído: %s no ar.\n' "$(git rev-parse --short HEAD 2>/dev/null || echo 'versão atual')"
    usuarios="$(dc exec -T postgres psql -U mrouter -d mrouter -At -c 'SELECT count(*) FROM "User"' 2>/dev/null || echo '?')"
    if [[ "$usuarios" == 0 ]]; then
      # O link pronto (com o token no #fragmento) sai do log da app; se ainda não saiu, o comando para buscá-lo.
      link="$(dc logs --no-log-prefix app 2>/dev/null | grep -oE 'https?://[^ ]*/primeiro-acesso#token=[A-Za-z0-9_-]*' | tail -1 || true)"
      echo "Instância nova, sem proprietário. Abra o link de primeiro acesso (o token já vai nele):"
      echo "  ${link:-(ainda não está no log: cd $APP_DIR && docker compose -f docker-compose.prod.yml --env-file $ENV_FILE logs app | grep 'primeiro acesso')}"
      echo "  Vale até criar o proprietário; um reinício da app gera outro."
    fi
    # O disco do VPS não pode crescer a cada deploy. A imagem anterior deste projeto sai se perdeu
    # a etiqueta e nenhum container a usa; o cache do construtor deste projeto fica no teto de
    # MR_CACHE_LIMITE (vazio desliga). O cache dos outros projetos não é tocado.
    for id in ${antigas[@]+"${antigas[@]}"}; do
      [[ "$(docker image inspect --format '{{len .RepoTags}}' "$id" 2>/dev/null || true)" == 0 ]] || continue
      [[ -z "$(docker ps -aq --filter "ancestor=$id" 2>/dev/null)" ]] || continue
      docker rmi "$id" >/dev/null 2>&1 || true
    done
    limite="${MR_CACHE_LIMITE-5GB}"
    if [[ -n "$limite" && "$construtor_proprio" == 1 ]]; then
      docker buildx prune --builder "$construtor" -f --reserved-space "$limite" >/dev/null 2>&1 ||
        docker buildx prune --builder "$construtor" -f --keep-storage "$limite" >/dev/null 2>&1 || true
    fi
    # Imagens antigas sem nome e cache de build de mais de 7 dias, da máquina inteira.
    if [[ "${MR_SEM_PODA:-1}" == 0 ]]; then
      docker image prune -f >/dev/null 2>&1 || true
      docker builder prune -f --filter until=168h >/dev/null 2>&1 || true
    fi
    exit 0
  fi
  sleep 2
done
dc logs --tail 80 app >&2 || true
# A ponte (a mesma versão nova) fica de pé atendendo: o tráfego não cai enquanto alguém olha a app.
[[ "$sem_queda" == 1 && "$(saude_da_ponte)" == healthy ]] && echo "A ponte segue atendendo com a versão nova; a app não subiu." >&2
falha "a app não respondeu 200 em /api/health em 90 s."
