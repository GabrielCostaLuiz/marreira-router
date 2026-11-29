---
paths:
  - "Dockerfile"
  - ".dockerignore"
  - "docker-compose*.yml"
  - ".env.prod.example"
  - "scripts/deploy.sh"
  - "scripts/backup.sh"
  - "scripts/instalar.sh"
  - "scripts/redefinir-senha.sh"
---

# Produção (Docker Compose num VPS)

Como subir, atualizar, fazer backup e restaurar: seção "Produção" do `README.pt-BR.md` ("Production" no `README.md`). Aqui ficam as decisões.

Onde ESTA instalação roda (servidor, domínio, particularidades): `.claude/rules/producao-local.md`, fora do git. Sem esse
arquivo, pergunte antes de qualquer comando por SSH.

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
  `register`, e o pedido que cai no container recém-criado espera o arranque (1,3 s no PC; ~5 s num servidor com outro build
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
- **Primeira instalação = `scripts/instalar.sh`** (29/11/2026): cria o `.env.prod` (senha e chave-mestra geradas ali, nunca
  regravado) e chama o `deploy.sh` com `SEM_GIT=1`. Com `http://localhost`, `MR_PROXIES_CONFIAVEIS=0`.
