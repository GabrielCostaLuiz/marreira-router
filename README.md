# Marreira Router

Roteador de IA self-hosted: **um endpoint compatível com OpenAI, Anthropic e Gemini** que distribui as requisições
entre várias contas de vários provedores (assinaturas OAuth, chaves de API, modelos locais), com pools de contas,
combos por estágios, chaves com escopo por conta e o rastro de cada decisão.

Nasce do protótipo de interface (`Prototipos/marreira-router`) e reaproveita o motor de tradução e de provedores do
[9router](https://github.com/decolua/9router) (MIT), corrigindo o que faltava nele.

> **Status:** fase 1 em construção. Pronto até aqui: fundação (E0), motor do 9router integrado (E1), modelo de
> dados com cofre (E2) e motor de roteamento (E3). Ver o [plano por etapas](#etapas-da-fase-1).

## Stack

| Camada | Escolha |
|---|---|
| App | Next.js 16.4 (App Router, build com **webpack**), React 19, TypeScript estrito |
| Banco | Postgres 17 + Prisma 7 (adapter `pg`) |
| Provedores e tradução | motor `open-sse` do 9router v0.5.123, copiado em [`vendor/9router/`](vendor/9router/NOTICE.md) |
| Testes | Vitest 5 |
| Gerenciador | pnpm 11 (Node ≥ 24.14) |

## Motor do 9router

O motor de tradução entre formatos (OpenAI, Anthropic, Responses, Gemini) e de chamada a cada provedor vem do
9router, copiado **sem edição** em `vendor/9router/`. O que é nosso fica fora: a fachada tipada e os adaptadores em
`src/upstream/`, e as correções ao código dele em [`vendor/patches/`](vendor/patches), aplicadas pelo script de sync.

```bash
node scripts/sync-9router.mjs --ref v0.5.124   # puxa outra versão, reaplica os patches
pnpm test && pnpm build                        # a suíte de contrato diz se o motor novo continua servindo
```

| Patch | Corrige |
|---|---|
| 001 | no stream OpenAI, o uso real (que chega depois do `finish_reason`) perdia para a estimativa de +2000 tokens |
| 002 | a estimativa de uso sai marcada como estimativa |
| 003 | caminho do worker do DeepSeek Web configurável (`DEEPSEEK_POW_WORKER_PATH`) |

## Como rodar (desenvolvimento)

```bash
pnpm install
cp .env.example .env
pnpm db:up            # Postgres em 127.0.0.1:55440 (docker compose)
pnpm db:migrate       # aplica as migrações
pnpm dev              # http://127.0.0.1:20140
```

| Comando | O que faz |
|---|---|
| `pnpm verificar` | typecheck + lint + testes (o portão de cada commit) |
| `pnpm test` | só os testes (os `*.server.test.ts` usam o banco `mrouter_teste`, criado sozinho: precisa do `pnpm db:up`) |
| `pnpm db:deploy` | aplica migrações sem gerar novas (produção) |

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | conexão do Postgres |
| `LOG_LEVEL` | nível do log (`info` por padrão; `silent` nos testes) |
| `MR_DATA_DIR` | pasta de dados do motor (padrão `./data`); nunca a de um 9router instalado |
| `MR_MASTER_KEY` | chave mestra do cofre (32 bytes, `openssl rand -base64 32`); sem ela o app não abre o cofre |

O `.env.example` é a lista completa. Nenhum segredo é versionado.

## Endpoints

| Rota | O que é |
|---|---|
| `GET /api/health` | público e sem cache: `{"status":"ok","db":"up","uptime":…,"timestamp":…}`, 200 ou 503 |
| `/v1/*` | API compatível (chega na etapa E4); reescrita para `/api/v1/*` |

## Etapas da fase 1

| Etapa | Conteúdo | Status |
|---|---|---|
| E0 | Fundação: projeto, banco, health check, documentação | pronto |
| E1 | Motor do 9router copiado + adaptadores + suíte de contrato | pronto |
| E2 | Modelo de dados + cofre de credenciais | pronto |
| E3 | Motor de roteamento (seletores, escopo, estágios, estratégias, rastro) | pronto |
| E4 | Proxy `/v1` (chat, messages, responses, models) | — |
| E5 | Login seguro + casca do painel | — |
| E6 | Telas da fase 1 com dados reais | — |
| E7 | Importar do 9router | — |
| E8 | Produção: Docker, compose, `scripts/deploy.sh` | — |

## Licença e créditos

O código em `vendor/9router/` é do 9router (© decolua, licença MIT), mantido com o aviso original.
