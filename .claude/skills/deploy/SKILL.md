---
name: deploy
description: Publica o Marreira Router em produção (roteador.marreira.dev, no horus) pelo scripts/deploy.sh, com o portão local, a medição externa do /api/health durante a troca e a conferência depois. Use quando o Paulo digitar /deploy.
disable-model-invocation: true
---

# /deploy: publicar o Marreira Router

O Paulo digitar `/deploy` é a aprovação **deste** deploy, e ela não vale para o próximo. Fora disso, só há deploy com
a aprovação dele pelo `AskUserQuestion`. As decisões de produção (onde roda, ponte, backup, limites medidos) estão em
`.claude/rules/producao.md`; aqui fica o passo a passo.

Servidor: `ssh -p 2207 root@147.15.115.81`, app em `/opt/stack/apps/marreira-router`, containers `mrouter-app-1` e
`mrouter-postgres-1`. `<scratchpad>` abaixo é a pasta temporária da sessão.

## 1. Antes

1. `git status` limpo e em `main`. Se houver mudança por commitar, pare e pergunte: não commite só para publicar.
2. Rode o portão local, `pnpm verificar` (typecheck, lint e testes). O CI do GitHub não roda desde 28/11/2026 por
   cobrança da conta, então este é o portão. Os testes de servidor usam o Postgres de dev: ligue com
   `docker start marreira-router-postgres-1` (ou `pnpm db:up`), e quem ligou desliga no fim.
3. `git push origin main`, e confira que `git rev-parse origin/main` é igual a `HEAD`.
4. Veja a versão no ar com `ssh -p 2207 root@147.15.115.81 "git -C /opt/stack/apps/marreira-router rev-parse --short HEAD"`
   e o que vai entrar com `git log --oneline <no ar>..HEAD`.
5. Se o próprio script mudou (`git diff --quiet <no ar> HEAD -- scripts/deploy.sh` falha), atualize o servidor antes:
   `ssh ... "git -C /opt/stack/apps/marreira-router pull --ff-only origin main"`. O motivo: o bash lê o script aos
   poucos, e o `reset` no meio da execução trocaria o arquivo que está rodando. Nunca rode `git reset --hard` por SSH
   na mão: o modo automático barra, e o script já faz o dele.
6. Se `prisma/migrations/` mudou, a migração precisa ser compatível com a versão anterior, que segue atendendo durante
   a migração e a troca. Se não for, pare e pergunte.
7. Veja a carga do horus com `ssh ... uptime`. Com load acima de ~6 (são 12 núcleos) por causa do build de outro
   projeto, espere ou pergunte. O build disputando a máquina engasga a app antiga: em 28/11/2026, com carga 18,9,
   3 sondas não tiveram resposta.

## 2. Deploy

1. Ligue o medidor externo em segundo plano (`run_in_background`):
   `bash .claude/skills/deploy/medir-saude.sh "<scratchpad>/saude.log" "<scratchpad>/parar-medidor"`
   Ele consulta o `/api/health` público a cada 0,5 s, com hora UTC, e para sozinho em 20 min.
2. Rode `ssh -p 2207 root@147.15.115.81 "bash /opt/stack/apps/marreira-router/scripts/deploy.sh"`, com timeout de
   600000. A ordem do script é código, imagens, Postgres, backup validado, migrações, ponte, app nova, health e saída
   da ponte. O fim esperado é `Deploy concluído: <commit> no ar.`
3. Se o backup, a migração ou a ponte falhar, a versão anterior segue no ar. Não tente por outro caminho: leia o erro,
   relate e pergunte.

## 3. Depois

1. Pare o medidor (`touch "<scratchpad>/parar-medidor"`) e resuma a medição:
   `bash .claude/skills/deploy/resumir-medicao.sh "<scratchpad>/saude.log" "$(ssh -p 2207 root@147.15.115.81 "docker inspect -f '{{.State.StartedAt}}' mrouter-app-1")"`
   O resumo separa as falhas da troca (de 30 s antes a 60 s depois de a app nova subir) das outras, que em geral
   acontecem durante o build.
2. Confira a produção:
   - `curl -s https://roteador.marreira.dev/api/health` responde `ok` com `uptime` pequeno;
   - `docker ps` mostra a app `healthy` e nenhuma ponte;
   - `docker logs mrouter-app-1 2>&1 | grep -ci error` dá 0;
   - o que o deploy mudou funciona (rota nova, cabeçalho, tela pública).

   Para ler o banco de produção, só `SELECT` dentro de `BEGIN READ ONLY` (`docker exec -i mrouter-postgres-1 psql -U
   mrouter -d mrouter`), e nunca a coluna `credentials`.
3. Desligue o que esta sessão ligou: o medidor e o Postgres de dev.
4. Relate ao Paulo:
   - o commit no ar e o que entrou;
   - o backup (tamanho) e as migrações;
   - a medição (sondas e falhas, quantas na troca e quantas no build);
   - o que foi conferido;
   - o comando do deploy em uma linha.

   Mande também o aviso no zap (regra `whatsapp-notify-plans`).
5. Se a medição ensinar algo novo (um limite ou uma queda), anote em `.claude/rules/producao.md`.
