---
paths:
  - "Dockerfile"
  - ".dockerignore"
  - "docker-compose.prod.yml"
  - ".env.prod.example"
  - "scripts/deploy.sh"
  - "scripts/backup.sh"
---

# Produção (Docker Compose num VPS)

Como subir, atualizar, fazer backup e restaurar: seção "Produção" do `README.md`. Aqui ficam as decisões.

## Onde roda (desde 27/11/2026)

- **horus** (`ssh -p 2207 root@147.15.115.81`), em `/opt/stack/apps/marreira-router`, com o domínio
  `https://roteador.marreira.dev`. Deploy: `ssh -p 2207 root@147.15.115.81 "bash /opt/stack/apps/marreira-router/scripts/deploy.sh"`.
- Atrás do Traefik do repositório `marreiradigital/vps-stack-infra` (rota `traefik/dynamic/marreira-router.yml`,
  apelido `mrouter-app` na rede `edge` pelo `docker-compose.edge.yml`). O TLS é da borda do provedor (openresty), não
  do Traefik: `MR_PROXIES_CONFIAVEIS=2` (borda + Traefik). O deploy da infra testa cada domínio e reprova 5xx: rota nova
  só depois de a app responder.
- Código pelo GitHub privado `marreiradigital/marreira-router`, com chave de deploy só de leitura (alias SSH
  `gh-marreira-router` no root do horus). Cópia do `.env.prod` (chave-mestra inclusa) no cofre do PC:
  `~/.secrets/marreira-router-prod.env`.
- O Docker do horus esgotou os blocos de endereço padrão: a rede interna usa `MR_SUBREDE=10.90.20.0/24`
  (`docker-compose.subrede.yml`). O `.env.prod` de lá liga os dois extras: `MR_COMPOSE_EXTRA="docker-compose.edge.yml
  docker-compose.subrede.yml"`.
- Backup diário: cron do root no horus às 07:00 UTC (03:00 em Manaus), ligado em 27/11/2026, log em
  `backups/backup.log`. Antes de ligar, o `scripts/backup.sh` rodou com o ambiente mínimo do cron (`env -i`,
  `PATH=/usr/bin:/bin`) e validou. O crontab do root tem também uma linha do prospecta: mexer só por acréscimo.
- **Cópia fora do horus: ainda não existe** (adiada pelo Paulo em 28/11/2026). O broker `sso.marreira.dev` não serve:
  é só OAuth do Google e está sendo aposentado. Até haver destino, o disco do horus é o único lugar dos dumps.
- No mesmo horus roda o 9router `ia-router.marreira.dev` (infra): conta de assinatura que gira o refresh token (Codex)
  nunca fica nos dois ao mesmo tempo.

## Decidido

- **Deploy só pelo `scripts/deploy.sh`**, conduzido pela skill `/deploy` (portão local, medidor externo, conferência),
  código pelo git (`fetch` + `reset --hard origin/$BRANCH`); `SEM_GIT=1` só para testar uma cópia local. Ordem: imagens → Postgres → backup validado → `prisma migrate deploy` → app → health.
  Falhou backup ou migração, a versão anterior segue no ar. O script se atualiza no meio da própria execução (o bash
  lê aos poucos): quando o `deploy.sh` muda, antes do deploy vai um `git pull --ff-only` no servidor.
- **Sem queda com o edge** (27/11/2026): com `docker-compose.edge.yml` no `MR_COMPOSE_EXTRA`, a versão nova sobe antes
  como `ponte` (perfil `ponte`, mesmo alias `mrouter-app`, sem porta no host, saudável pelo healthcheck), o Traefik
  manda para as duas, a app troca (a antiga termina os streams; conexão nova cai na ponte) e a ponte sai depois. Dois
  processos de pé por alguns segundos: por isso a renovação de token tem trava no banco e as tarefas param no SIGTERM.
  Migração precisa ser compatível com a versão anterior (ela segue atendendo durante a migração e a troca).
  Medido em 28/11/2026 (1º deploy assim): a troca não perde conexão (repro local com a imagem real e o mesmo Traefik:
  0 falhas em 1.939 pedidos a cada 50 ms, 3 trocas). Limite conhecido: o Next aceita conexão antes de terminar o
  `register`, e o pedido que cai no container recém-criado espera o arranque (1,3 s no PC; ~5 s no horus com outro build
  rodando, o 499 das 11:16:25 UTC). Build na própria máquina engasga a app antiga (3 sondas de 5 s durante a compilação).
- **Migração = `prisma migrate deploy`** no estágio `migrador` (serviço `migrar`, perfil `ferramentas`): aplica só o
  pendente, nunca reseta. Nunca `db push` nem `migrate reset` em produção.
- **Imagem `app`**: standalone + `.next/static` + o worker do DeepSeek (`deepseek-pow-worker.mjs` e o `-hash.js` que
  ele importa), que o motor abre pelo disco. Arquivo novo que o motor do 9router leia do disco em runtime entra aqui.
- **Migrador com o `node_modules` inteiro (~1,4 GB)**: o Prisma CLI vem do lockfile, reprodutível. Enxugar exigiria
  instalar o CLI fora do lockfile. O deploy poda imagens órfãs e cache de build com mais de 7 dias.
- **`"type": "module"` só em `/app/vendor/9router/open-sse/lib/` da imagem** (worker + hash): tira o aviso do Node a cada
  worker sem mexer no `package.json` do vendor (que precisa ficar sem, ver `upstream.md`).
- **`prisma.config.ts` importa `tools/arquivos-de-env.ts`**: o estágio `deps` (postinstall) e o `migrador` copiam esse
  arquivo. Mudou o que o config importa, muda o Dockerfile.
- **Backup validado de verdade** (`scripts/backup.sh`): dump dentro do container do Postgres (mesma versão),
  restauração em `mrouter_validacao`, contagem tabela a tabela (as de escrita contínua só precisam existir), manifesto
  `.json`. Só então rotação (quantidade E GB; nunca apaga o recém-feito). Limpeza da falha roda sempre (`trap`).
- **Ordenação para o `join`** com `LC_ALL=C` dos dois lados: o `ORDER BY` do Postgres usa a collation do banco.
- **App só em `127.0.0.1`**; Postgres sem porta publicada. TLS e domínio no proxy reverso do servidor.
- `POSTGRES_PASSWORD` só com letras e números (vai dentro da URL do banco): `openssl rand -hex 24`.
