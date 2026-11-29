# Marreira Router

Roteador de IA self-hosted (na linha do 9router): um endpoint compatível com OpenAI/Anthropic/Gemini sobre várias
contas de vários provedores. O que vale em TODA tarefa está aqui; o detalhe de cada área mora em `.claude/rules/`
(carrega sozinho quando o código da área é tocado) e em `docs/`.

## Stack

Next.js 16.4 (App Router, **sem** `cacheComponents`, dev e build com **`--webpack`**) · React 19 · TS estrito ·
Postgres 17 + Prisma 7 (adapter `pg`, client gerado em `src/generated/prisma`) · Vitest 5 · pnpm 11 · Node ≥ 24.14.

## Comandos

`pnpm db:up` (Postgres dev em 127.0.0.1:55440) · `pnpm dev` (porta 20140) · `pnpm verificar` (typecheck + lint +
testes: o portão de todo commit) · `pnpm db:migrate` (migra **e** gera o client; o `prisma migrate dev` sozinho não
gera no Prisma 7). Testes `*.server.test.ts` rodam no banco `mrouter_teste` (criado sozinho; precisa do `db:up`).

## Arquitetura (fronteiras por pasta)

| Pasta | O que é | Pode importar |
|---|---|---|
| `src/engine/` | motor de roteamento puro (decisão + rastro) | nada de I/O: sem `node:*`, Prisma, Next ou `fetch` |
| `vendor/9router/` | cópia **verbatim** do motor do 9router (`open-sse` + `src/lib/oauth`) | — (não editar à mão) |
| `src/upstream/` | fachada tipada + adaptadores que o código copiado importa | `vendor/9router`, `src/server` |
| `src/server/` | banco, cofre, executor do proxy, tarefas de fundo | tudo |
| `src/app/api/v1/` | rotas da API compatível (`/v1/*` é reescrito para cá) | `src/server`, `src/engine` |

## Convenções

- Texto de UI em pt-BR (acentuado) e inglês, sempre pelo dicionário (`src/i18n/`), nunca solto no componente;
  identificador, rota e enum sem acento. Commit em pt-BR, header sem acento.
- Log só pelo `src/lib/log.ts` (`logDaArea('<area>')`); nunca `console.log` no app. Segredo nunca no log.
- Segredo nunca no repositório: vem do ambiente (cofre `~/.secrets/` no PC). O app falha em vez de usar valor de reserva.
- Rotas de API dinâmicas com `export const dynamic = 'force-dynamic'`; resposta de `/api/health` sem cache.
- Cache, fila ou contador em memória no servidor só por `unicoNoProcesso` (`src/server/unico.ts`): o build dá a cada
  camada (páginas e rotas, ações, instrumentação) a própria cópia do módulo, e variável de topo vira três.

## Proibições

- Não editar arquivo em `vendor/9router/` à mão: versão nova entra pelo `scripts/sync-9router.mjs`, correção no
  código dele entra como `vendor/patches/NNN-*.patch`, comportamento nosso entra por adaptador em `src/upstream/`.
- Não gravar configuração global de ferramenta do usuário (`~/.claude/settings.json`, `~/.codex/config.toml`): a
  tela de Integrações gera perfil isolado para colar.
- Não criar senha padrão nem conta de admin com senha literal.

## Mapa

- Uso, instalação, endpoints e variáveis: `README.md` (inglês) e `README.pt-BR.md`, sempre os dois juntos.
- Motor do 9router (cópia, sync, patches, adaptadores, armadilhas do bundler e do uso de tokens): `.claude/rules/upstream.md`.
- ElevenLabs além da fala e da transcrição do motor (créditos, API nativa, vozes): `.claude/rules/elevenlabs.md`.
- Cofre de credenciais e chaves de API (hierarquia de chaves, AAD por conta, rotação): `.claude/rules/cofre.md`.
- Motor de roteamento (arquivos, semântica decidida de seletor, escopo, orçamento, falhas): `.claude/rules/engine.md`.
- Proxy `/v1` (executor, keep-alive, IP do cliente, credenciais, registro, o que volta ao cliente): `.claude/rules/proxy.md`.
- Compressor (política em cadeia, perfis, o que nunca é tocado, economia medida): `.claude/rules/compressao.md`.
- Login do painel (primeiro acesso, trava, 2FA, papéis, seed de dev): `.claude/rules/login.md`.
- Importação do 9router (de/para, o que não vem, proteção da rota de envio): `.claude/rules/importar.md`.
- Produção (imagem, compose, deploy, backup validado e restauração): `.claude/rules/producao.md` + `README.pt-BR.md`, "Produção".
  Publicar passo a passo (portão, medição da troca, conferência): `/deploy` (`.claude/skills/deploy/`).
- Tarefas de fundo (faxina do registro pela retenção; como entra uma tarefa nova): `.claude/rules/tarefas.md`.
- Painel (casca, navegação como fonte única, modais, dropdown próprio, CSS do protótipo, como conferir a tela): `.claude/rules/painel.md`.
- Idiomas (dicionário pt-BR + inglês, quem escolhe o idioma, como um texto chega à tela, áreas e em que idioma cada uma sai): `.claude/rules/idiomas.md`.
- Protótipo de interface (fonte do visual e do modelo de dados): fora deste repositório; o caminho está em
  `.claude/rules/producao-local.md`.
