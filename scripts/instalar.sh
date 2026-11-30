#!/usr/bin/env bash
# Primeira instalação com Docker (servidor ou a sua máquina), num comando só, dentro do repositório clonado:
#   bash scripts/instalar.sh                                              # pergunta o endereço público
#   MR_URL_PUBLICA=https://router.exemplo.com bash scripts/instalar.sh    # sem perguntar nada
#
# Cria o .env.prod (com a senha do banco e a chave-mestra geradas aqui) e chama o scripts/deploy.sh, que constrói as
# imagens, aplica as migrações, sobe a app e mostra o link do primeiro acesso. Idempotente: .env.prod que já existe é
# usado como está, nunca regravado (a chave-mestra dele é a que abre as credenciais guardadas).
#
# Variáveis: MR_URL_PUBLICA, MR_PORTA (20140), MR_PROXIES_CONFIAVEIS (1 com https, 0 com http), MR_COMPOSE_EXTRA
# (ex.: docker-compose.limites.yml, num servidor compartilhado), ENV_FILE (.env.prod).
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$APP_DIR"
export ENV_FILE="${ENV_FILE:-.env.prod}"

# Mensagens no idioma do terminal: português (LANG pt*) ou inglês.
t() { if [[ "${LC_ALL:-${LANG:-}}" == pt* ]]; then printf '%s\n' "$2"; else printf '%s\n' "$1"; fi; }
falha() {
  printf '\n%s\n' "$(t "INSTALL FAILED: $1" "A INSTALAÇÃO FALHOU: $2")" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 || falha "Docker not found. Install it first: https://docs.docker.com/engine/install/" "Docker não encontrado. Instale antes: https://docs.docker.com/engine/install/"
docker compose version >/dev/null 2>&1 || falha "Docker Compose v2 not found (docker compose)." "Docker Compose v2 não encontrado (docker compose)."
docker info >/dev/null 2>&1 || falha "cannot reach the Docker daemon (is it running? is your user in the docker group?)." "sem acesso ao Docker (ele está de pé? seu usuário está no grupo docker?)."

hexadecimal() { head -c "$1" /dev/urandom | od -An -v -tx1 | tr -d ' \n'; }
base64_de() { head -c "$1" /dev/urandom | base64 | tr -d '\n'; }

if [[ -f "$ENV_FILE" ]]; then
  t "Using the existing $ENV_FILE (not changed)." "Usando o $ENV_FILE que já existe (sem mexer nele)."
else
  url="${MR_URL_PUBLICA:-}"
  if [[ -z "$url" ]]; then
    [[ -t 0 ]] || falha "set MR_URL_PUBLICA (there is no terminal to ask)." "defina MR_URL_PUBLICA (não há terminal para perguntar)."
    t "Public address of the panel and the API (https://router.example.com, or http://localhost:${MR_PORTA:-20140} to try it here):" \
      "Endereço público do painel e da API (https://router.exemplo.com, ou http://localhost:${MR_PORTA:-20140} para testar aqui):"
    read -r -p "> " url
  fi
  url="${url%/}"
  [[ "$url" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || falha "invalid address: '$url' (expected https://host, with no path)." "endereço inválido: '$url' (o esperado é https://host, sem caminho)."
  proxies="${MR_PROXIES_CONFIAVEIS:-$([[ "$url" == https://* ]] && echo 1 || echo 0)}"

  umask 077
  # Grava num arquivo à parte e só então troca: interrompido no meio, não sobra um .env.prod pela metade.
  sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(hexadecimal 24)|" \
    -e "s|^MR_MASTER_KEY=.*|MR_MASTER_KEY=$(base64_de 32)|" \
    -e "s|^MR_URL_PUBLICA=.*|MR_URL_PUBLICA=$url|" \
    -e "s|^MR_PROXIES_CONFIAVEIS=.*|MR_PROXIES_CONFIAVEIS=$proxies|" \
    -e "s|^MR_PORTA=.*|MR_PORTA=${MR_PORTA:-20140}|" \
    -e "s|^MR_COMPOSE_EXTRA=.*|MR_COMPOSE_EXTRA=${MR_COMPOSE_EXTRA:-}|" \
    .env.prod.example >"$ENV_FILE.novo"
  mv "$ENV_FILE.novo" "$ENV_FILE"
  t "Created $ENV_FILE. Keep a copy of MR_MASTER_KEY OFF this server: without it, not even a backup opens the accounts' credentials." \
    "Criei o $ENV_FILE. Guarde uma cópia da MR_MASTER_KEY FORA deste servidor: sem ela, nem o backup abre as credenciais das contas."
fi

# O código acabou de ser clonado: o deploy não busca nem reposiciona o repositório, e não poda nada numa máquina que pode
# ter outros projetos.
SEM_GIT=1 MR_SEM_PODA=1 bash scripts/deploy.sh
