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

## Decidido

- **Deploy só pelo `scripts/deploy.sh`**, código pelo git (`fetch` + `reset --hard origin/$BRANCH`); `SEM_GIT=1` só
  para testar uma cópia local. Ordem: imagens → Postgres → backup validado → `prisma migrate deploy` → app → health.
  Falhou backup ou migração, a versão anterior segue no ar.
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
