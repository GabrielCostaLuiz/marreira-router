---
name: deploy
description: Publica o Marreira Router em produção pelo scripts/deploy.sh, com o portão local, a medição externa do /api/health durante a troca e a conferência depois. Use quando o Paulo digitar /deploy.
disable-model-invocation: true
---

# /deploy: publicar o Marreira Router

O Paulo digitar `/deploy` é a aprovação **deste** deploy, e ela não vale para o próximo. Fora disso, só há deploy com
a aprovação dele pelo `AskUserQuestion`. As decisões de produção (onde roda, ponte, backup, limites medidos) estão em
`.claude/rules/producao.md`; aqui fica o passo a passo.

`<ssh>`, `<pasta>` e `<endereco>` abaixo são desta instalação: leia `.claude/rules/producao-local.md` (fora do git) antes
de começar; sem ele, pergunte. Containers: `mrouter-app-1` e `mrouter-postgres-1`. `<scratchpad>` é a pasta temporária da
sessão.

## 1. Antes

1. `git status` limpo e em `main`. Se houver mudança por commitar, pare e pergunte: não commite só para publicar.
2. Rode o portão local, `pnpm verificar` (typecheck, lint e testes). Os testes de servidor usam o Postgres de dev: ligue com
   `docker start marreira-router-postgres-1` (ou `pnpm db:up`), e quem ligou desliga no fim.
3. `git push origin main`, e confira que `git rev-parse origin/main` é igual a `HEAD`.
4. Veja a versão no ar com `<ssh> "git -C <pasta> rev-parse --short HEAD"`
   e o que vai entrar com `git log --oneline <no ar>..HEAD`.
5. Se o próprio script mudou (`git diff --quiet <no ar> HEAD -- scripts/deploy.sh` falha), atualize o servidor antes:
   `ssh ... "git -C <pasta> pull --ff-only origin main"`. O motivo: o bash lê o script aos
   poucos, e o `reset` no meio da execução trocaria o arquivo que está rodando. Nunca rode `git reset --hard` por SSH
   na mão: o modo automático barra, e o script já faz o dele.
6. Se `prisma/migrations/` mudou, a migração precisa ser compatível com a versão anterior, que segue atendendo durante
   a migração e a troca. Se não for, pare e pergunte.
7. Veja a carga do servidor com `<ssh> uptime`. Com a máquina ocupada pelo build de outro projeto, espere ou pergunte: o
   build disputando a CPU engasga a app antiga e as sondas ficam sem resposta.

## 2. Deploy

1. Ligue o medidor externo em segundo plano (`run_in_background`):
   `bash .claude/skills/deploy/medir-saude.sh "<scratchpad>/saude.log" "<scratchpad>/parar-medidor" <endereco>/api/health`
   Ele consulta o `/api/health` público a cada 0,5 s, com hora UTC, e para sozinho em 20 min.
2. Rode `<ssh> "bash <pasta>/scripts/deploy.sh"`, com timeout de
   600000. A ordem do script é código, imagens, Postgres, backup validado, migrações, ponte, app nova, health e saída
   da ponte. O fim esperado é `Deploy concluído: <commit> no ar.`
3. Se o backup, a migração ou a ponte falhar, a versão anterior segue no ar. Não tente por outro caminho: leia o erro,
   relate e pergunte.

## 3. Depois

1. Pare o medidor (`touch "<scratchpad>/parar-medidor"`) e resuma a medição:
   `bash .claude/skills/deploy/resumir-medicao.sh "<scratchpad>/saude.log" "$(<ssh> "docker inspect -f '{{.State.StartedAt}}' mrouter-app-1")"`
   O resumo separa as falhas da troca (de 30 s antes a 60 s depois de a app nova subir) das outras, que em geral
   acontecem durante o build.
2. Confira a produção:
   - `curl -s <endereco>/api/health` responde `ok` com `uptime` pequeno;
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
