# Marreira Router

Roteador de IA self-hosted: **um endpoint compatível com OpenAI, Anthropic e Gemini** que distribui as requisições
entre várias contas de vários provedores (assinaturas OAuth, chaves de API, modelos locais), com pools de contas,
combos por estágios, chaves com escopo por conta e o rastro de cada decisão.

Nasce do protótipo de interface (`Prototipos/marreira-router`) e reaproveita o motor de tradução e de provedores do
[9router](https://github.com/decolua/9router) (MIT), corrigindo o que faltava nele.

> **Status:** fase 1 pronta e testada localmente (E0-E8), ainda sem servidor. O login das assinaturas pelo painel
> está pronto e falta ser usado com uma conta de verdade. Ver o [plano por etapas](#etapas-da-fase-1).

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
pnpm dev              # http://localhost:20140
```

| Comando | O que faz |
|---|---|
| `pnpm verificar` | typecheck + lint + testes (o portão de cada commit). O CI ([`.github/workflows/verificar.yml`](.github/workflows/verificar.yml)) roda o mesmo, mais o `pnpm build`, a cada push e pull request |
| `pnpm test` | só os testes (os `*.server.test.ts` usam o banco `mrouter_teste`, criado sozinho: precisa do `pnpm db:up`) |
| `pnpm db:deploy` | aplica migrações sem gerar novas (produção) |
| `SEED_PASSWORD=… pnpm db:seed` | só em dev, banco local: cria a conta de teste do proprietário (a senha vem do ambiente, nunca literal) |
| `NOVA_SENHA=… pnpm senha:redefinir --email <e-mail>` | no servidor: troca a senha de uma conta do painel, destrava e derruba as sessões dela |
| `pnpm demo:semear` | popula o banco **de teste** com uma demonstração (provedores, contas, combos, chaves e ~40 requisições que passam pelo proxy real contra um provedor falso local). Para conferir telas; recusa banco que não seja local e de teste |
| `pnpm carga` | quanto o roteador acrescenta a um pedido, fase por fase (corpos de 50 KB, 1 MB e 5 MB contra o provedor falso local, no banco **de teste**) |
| `ARQUIVO_9ROUTER=<data.sqlite> pnpm importar:9router` | prévia da importação de um 9router no banco do `.env` (local); com `APLICAR=1`, importa contas e combos. Em produção, importe pelo painel (Configurações → Importar) |

**Primeiro acesso:** não existe senha padrão. Com a instância vazia, o servidor imprime no log um token de uso único
e o endereço `/primeiro-acesso`; é lá que nasce a conta de proprietário, já com os códigos de recuperação e o app
autenticador. Sem servidor de e-mail, "esqueci a senha" é o `pnpm senha:redefinir` (ou a chave de acesso).

## Idiomas

O painel sai em **português (Brasil)** e em **inglês**. Quem decide, em ordem:

| Ordem | De onde vem | Onde muda |
|---|---|---|
| 1 | a escolha da pessoa neste navegador (cookie `mr-idioma`) | menu da conta, paleta (Ctrl+K) ou o rodapé das telas de entrada |
| 2 | o idioma do navegador (`Accept-Language`) | nas preferências do navegador |
| 3 | o idioma da instância | Configurações → Geral (nasce com o de quem fez o primeiro acesso) |

Os textos moram em [`src/i18n/`](src/i18n/): um arquivo por área em `pt/` (a fonte) e o mesmo em `en/`, conferido pelo
compilador (chave faltando no inglês não compila). O que não tem ninguém olhando (rastro da decisão, auditoria gravada e
as mensagens de erro de `/v1`) sai no idioma da instância; o `error.code` é o mesmo nos dois. Texto novo fora do
dicionário reprova os testes (`texto-solto` nas telas, `texto-no-servidor` no resto).

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | conexão do Postgres |
| `LOG_LEVEL` | nível do log (`info` por padrão; `silent` nos testes) |
| `MR_DATA_DIR` | pasta de dados do motor (padrão `./data`); nunca a de um 9router instalado |
| `MR_MASTER_KEY` | chave mestra do cofre (32 bytes, `openssl rand -base64 32`); sem ela o app não abre o cofre |
| `MR_URL_PUBLICA` | endereço público do painel e da API (padrão `http://localhost:20140`); base dos links, dos cookies e da passkey |
| `MR_PROXIES_CONFIAVEIS` | proxies reversos confiáveis na frente do app (padrão 0). Com 0, o IP do cliente é desconhecido e a lista de IPs de uma chave recusa tudo |
| `MR_DESTINOS_INTERNOS` | endereços internos que um provedor pode usar (servidor local: `ollama:11434,192.168.0.10`). Fora da lista, endereço de loopback, rede privada ou nome de container é recusado (SSRF) |

O `.env.example` é a lista completa. Nenhum segredo é versionado.

## Produção (VPS com Docker)

| Arquivo | O que é |
|---|---|
| [`Dockerfile`](Dockerfile) | imagem Next.js standalone em Node 24, usuário não-root; estágio `migrador` só com o Prisma CLI |
| [`docker-compose.prod.yml`](docker-compose.prod.yml) | app (só em `127.0.0.1:MR_PORTA`) + Postgres 17 com volumes; `migrar` no perfil `ferramentas` |
| [`.env.prod.example`](.env.prod.example) | variáveis do servidor: copiar para `.env.prod` (fora do git) |
| [`scripts/deploy.sh`](scripts/deploy.sh) | git → imagens → backup validado → migrações → app nova → health check. Atrás do Traefik da rede edge, sem queda: a versão nova sobe antes como `ponte` (mesmo nome na rede) e só sai depois que a app trocou |
| [`scripts/backup.sh`](scripts/backup.sh) | `pg_dump` validado por restauração num banco descartável; rotação por quantidade e por GB |

**Primeira vez no servidor** (o repositório precisa de um remoto git que o servidor alcance):

```bash
git clone <remoto> /srv/marreira-router && cd /srv/marreira-router
cp .env.prod.example .env.prod && chmod 600 .env.prod   # preencher: POSTGRES_PASSWORD, MR_MASTER_KEY, MR_URL_PUBLICA
bash scripts/deploy.sh                                  # no fim, mostra o link de primeiro acesso (o token já vai nele)
```

**Atualizar** (um comando, do seu PC):

```bash
ssh -p <porta> <usuario>@<host> "bash /srv/marreira-router/scripts/deploy.sh"
```

O deploy para antes de trocar a versão se o backup não validar ou se uma migração falhar: o `prisma migrate deploy`
só aplica migrações pendentes e nunca reseta o banco. A versão anterior segue atendendo enquanto a nova é construída.

**Migração que falhou** (erro `P3018`; os deploys seguintes param com `P3009` até resolver): corrija ou remova a
migração no repositório, marque a tentativa como desfeita e rode o deploy de novo. O backup validado dessa execução
está em `backups/`.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod --profile ferramentas run --rm migrar \
  ./node_modules/.bin/prisma migrate resolve --rolled-back <nome_da_migracao>
```

**Proxy reverso** (TLS e domínio): a app escuta só em `127.0.0.1`. No Caddy, `reverse_proxy 127.0.0.1:20140` já
repassa o stream sem bufferizar; no nginx, `proxy_buffering off` e `proxy_read_timeout 600s` (raciocínio longo). Com um
proxy na frente, `MR_PROXIES_CONFIAVEIS=1`.

Com **Traefik numa rede Docker externa `edge`** (o caso do servidor), ponha `MR_COMPOSE_EXTRA=docker-compose.edge.yml` no
`.env.prod`: a app entra na rede com o nome `mrouter-app`, e a rota do Traefik aponta para `http://mrouter-app:20140`. Docker sem
bloco de endereço livre (`all predefined address pools have been fully subnetted`): acrescente
`docker-compose.subrede.yml` ao `MR_COMPOSE_EXTRA` e escolha a sub-rede em `MR_SUBREDE`.

**Backup:** o deploy faz um antes de migrar. Para o diário, um cron no servidor (o horário é o do servidor, quase sempre
UTC: 07:00 UTC = 03:00 em Manaus):

```bash
0 7 * * * cd /srv/marreira-router && bash scripts/backup.sh >> backups/backup.log 2>&1
```

Cada backup é restaurado num banco descartável e conferido tabela a tabela antes de entrar na pasta `backups/`, com um
manifesto `.json` ao lado; a rotação guarda até 14 arquivos e 5 GB (`MANTER`, `TETO_GB`). O dump leva as credenciais
das contas cifradas: **sem a mesma `MR_MASTER_KEY` elas não abrem** — guarde a chave fora do servidor. A cópia fora da
máquina (Google Drive) é da fase F4.

**Restaurar um backup** (troca o banco inteiro pelo do arquivo):

```bash
cd /srv/marreira-router
dc() { docker compose -f docker-compose.prod.yml --env-file .env.prod "$@"; }
bash scripts/backup.sh                       # rede de segurança: o estado de agora, validado
dc stop app
dc exec -T postgres dropdb -U mrouter mrouter
dc exec -T postgres createdb -U mrouter mrouter
dc exec -T postgres pg_restore -U mrouter -d mrouter --no-owner --exit-on-error < backups/mrouter-backup-<data>.dump
dc up -d app
```

## Endpoints

| Rota | O que é |
|---|---|
| `GET /api/health` | público e sem cache: `{"status":"ok","db":"up","uptime":…,"timestamp":…}`, 200 ou 503 |
| `GET /skill` e `GET /skill.md` | públicos: a skill que ensina um agente de IA (Claude Code, Codex e outros) a usar o roteador, no formato SKILL.md (`src/lib/skill.ts`, montada de `api-publica.ts` e `perfis.ts`). Só leva o endereço público. Idioma: `?lang=en` ou `?lang=pt-BR`, senão o `Accept-Language`, senão o da instância |
| `/api/auth/*` | login do painel (better-auth): senha, verificação em duas etapas, chave de acesso |
| `POST /v1/chat/completions` | formato OpenAI (Cursor, Cline, SDKs OpenAI) |
| `POST /v1/messages` | formato Anthropic (Claude Code) |
| `POST /v1/messages/count_tokens` | estimativa local de tokens |
| `POST /v1/responses` e `/v1/responses/compact` | Responses API (Codex) |
| `GET /v1/models` | só o que a chave pode chamar e que tem conta servindo agora; formato Anthropic com `anthropic-version` |
| `POST /v1/embeddings`, `/v1/images/generations` | vetores e imagem, pelo provedor que faz o serviço (modelo com prefixo: `openai/text-embedding-3-small`) |
| `POST /v1/audio/speech`, `/v1/audio/transcriptions` | fala (TTS) e transcrição (STT, `multipart/form-data`). ElevenLabs (conecta por chave): `el/eleven_v4` com o id da voz em `voice`, `el/scribe_v1` |
| Qualquer método em `/v1/elevenlabs/{caminho da API}` | API nativa do ElevenLabs, como veio (clonar e criar voz, música, efeitos, troca de voz, dublagem, agentes…): o SDK oficial aponta para `<roteador>/v1/elevenlabs` com a chave do roteador em `xi-api-key`. A chave precisa do nível "Só gerar" ou "Tudo" (Chaves → Segurança). WebSocket não passa |
| `POST /v1beta/models/{modelo}:generateContent` | formato Gemini (SDK do Google, Gemini CLI); também `:streamGenerateContent` e `:countTokens`. Chave em `x-goog-api-key` |

Para apontar Claude Code, Codex ou OpenCode, a tela **Integrações** gera um perfil isolado (pasta própria em
`~/.marreira/<ferramenta>`, aberta por `CLAUDE_CONFIG_DIR`, `CODEX_HOME` ou `OPENCODE_CONFIG`): a configuração global
da ferramenta nunca é tocada.

Todo `/v1/*` e `/v1beta/*` exige a chave do Marreira Router (`Authorization: Bearer mr_live_…`, `x-api-key`,
`x-goog-api-key` ou `xi-api-key`) e é reescrito para `/api/v1/*` e `/api/v1beta/*`. Pedido sem `stream` responde JSON.

| Cabeçalho | Sentido | O que faz |
|---|---|---|
| `X-MR-Accounts` / `X-MR-Exclude` | pedido | contas a usar / tirar (mesmo efeito de `modelo@conta` e `@!conta`; exige a chave permitir) |
| `X-MR-Strategy` | pedido | troca a estratégia de escolha (exige a chave permitir) |
| `X-MR-Session` | pedido | qual conversa é esta (`repo-api#feat-42`): mantém a sessão na mesma conta (afinidade); sem ele, vale a sessão que o cliente já manda |
| `X-MR-Compress: off` | pedido | desliga a compressão e a resposta concisa neste pedido (só desliga; ver "Economia de tokens") |
| `X-MR-Dry-Run: 1` | pedido | devolve o plano (estágios, candidatas, excluídas com motivo) sem chamar provedor |
| `X-MR-Explain: 1` | pedido | devolve o rastro da decisão em `X-MR-Trace` e o tempo de cada fase em `Server-Timing` (exige o diagnóstico na chave) |
| `X-MR-Request-Id` | resposta | id do registro da requisição |
| `X-MR-Served` | resposta | conta e modelo que serviram (`cc@principal claude-opus-5-5`) |
| `X-MR-Route` / `X-MR-Attempts` | resposta | combo e estágio (`dev-pesado#2`) / quantas tentativas |
| `X-MR-Schema` | resposta | `nativo` em pedido com JSON schema: foi no campo de saída estruturada do provedor. Conta que não garante o schema fica fora da rota; se nenhuma garante, a resposta é 400 |

## Economia de tokens

O compressor troca **saída de ferramenta** (terminal, busca, JSON) por um texto menor antes de mandar o pedido, e mede
quanto economizou. Nasce desligado. Os mesmos bytes saem em todo turno da conversa, então o cache de prompt do provedor
continua valendo. Leitura de arquivo nunca é mexida: o agente edita a partir dela.

| Escolha | Valores |
|---|---|
| Compressão | `desligado`, `observar` (calcula e grava, o pedido vai como veio), `aplicar` |
| Perfil | `seguro` (nenhuma informação some), `equilibrado` (+ resumo de git diff, git log, grep, find e ls), `agressivo` (+ corte do meio de saída com 250 linhas ou mais) |
| Resposta concisa | `desligada`, `leve`, `média`, `forte`: uma instrução a mais no system, reduz a saída |

A base fica em **Endpoint → Economia de tokens**; provedor, combo e chave podem ter a própria, e a mais específica manda
(chave > combo > provedor > instância). Comece em `observar` numa chave e veja na Visão geral quanto economizaria. O que
aconteceu em cada pedido está na gaveta da requisição e no CSV.

## Etapas da fase 1

| Etapa | Conteúdo | Status |
|---|---|---|
| E0 | Fundação: projeto, banco, health check, documentação | pronto |
| E1 | Motor do 9router copiado + adaptadores + suíte de contrato | pronto |
| E2 | Modelo de dados + cofre de credenciais | pronto |
| E3 | Motor de roteamento (seletores, escopo, estágios, estratégias, rastro) | pronto |
| E4 | Proxy `/v1` (chat, messages, responses, models, embeddings, imagem, fala, transcrição) e `/v1beta` (Gemini) | pronto, inclusive JSON schema no modo nativo de cada família (conta que não garante fica fora da rota). Em segundo plano: renova o token das contas em uso e, ao fim da espera de um 429 longo ou de um circuito aberto, confirma a volta da conta com um pedido mínimo (só contas que falharam ou atenderam nesta instância) |
| E5 | Login seguro + casca do painel | pronto (as telas com dados chegam na E6) |
| E6 | Telas da fase 1 com dados reais | pronto: Visão geral, Chaves de API, Provedores e contas, Combos, Requisições (com rastro e CSV), Saúde, Simulador de rota, Integrações, Endpoint, Pools, Modelos, Regras e Configurações (geral, padrões, equipe por convite). Conexão por chave, servidor local, compatível e login da assinatura (navegador ou código de dispositivo; num servidor, cola-se o endereço de volta) |
| E7 | Importar do 9router | pronto: Configurações → Importar (prévia, escolha das contas, combos e chave nova) e `pnpm importar:9router`. Credencial vai cifrada como veio; nenhum provedor é chamado |
| E8 | Produção: Docker, compose, `scripts/deploy.sh` | pronto e testado local (deploy do zero, deploy repetido, migração quebrada, restauração, rotação, health 503); ainda não está em servidor nenhum |

## Licença e créditos

O código em `vendor/9router/` é do 9router (© decolua, licença MIT), mantido com o aviso original.
