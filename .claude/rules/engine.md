---
paths:
  - "src/engine/**"
---

# Motor de roteamento (`src/engine/`)

Puro: recebe `Foto` (configuração + estado das contas) e `Pedido`, devolve `Plano` (estágios, candidatas em ordem,
excluídas com motivo, rastro). Relógio (`agora`), sorteio (`aleatorio`), afinidade e rodízio são INJETADOS. O guard
`pureza.test.ts` reprova `node:*`, Prisma, Next, `fetch`, `Date.now`, `Math.random` e `process` aqui dentro.
Mesmo plano serve o proxy (E4), o Simulador e o `X-MR-Dry-Run`.

| Arquivo | O que faz |
|---|---|
| `esquemas.ts` | Zod das colunas Json + catálogos (estratégias, portões): fonte única |
| `limites.ts` | faixas numéricas usadas em mais de um lugar (esquema, ação do painel, campo do formulário), sem Zod para o navegador importar. `TEMPO_LIMITE_S` (5 a 1800): a mesma na instância, no provedor e no estágio de combo |
| `pedido.ts` | interpreta `model` (`cc/x@{a,b}`, `@tag:`, `@!`, combo, virtual, `[1m]`) e o seletor |
| `regras.ts` | condições e ações das regras (Zod + avaliação no fuso da instância) |
| `estrategias.ts` | as 8 estratégias: ordenam e explicam ("folga de 36% na cota"). `COTA_ALTA_PCT` (90): o "Cota alta" (`warn`) é DERIVADO no `sobrepor` do estado vivo a partir da cota lida, nunca gravado. Em `latency`, conta sem medida vale 0 (otimista: entra para ser medida) e a amostra vem só de resposta em stream (tempo até começar) |
| `rede.ts` | IP em lista de CIDR (v4, v6, v4 mapeado) e `cidrValido` (formulários) |
| `escopo.ts` | `alcanceDoEscopo`: contas que uma chave alcança. Pequeno de propósito: o navegador importa (resumo da tela de chave) |
| `planejar.ts` | o planejador |
| `falhas.ts` | classe da falha, próximo passo, efeito na conta |
| `teste/foto-de-exemplo.ts` | a foto do `seed.js` do protótipo, para testes |

## Semântica decidida (não óbvia)

- **`autoRoute: false`** (Kiro) só vale no pedido SEM prefixo. Combo, modelo virtual e pool configurados pelo admin
  pedem a conta pelo nome; o seletor do cliente (`@gratis`) também.
- **Permissão de modelo da chave** checa o que o CLIENTE pediu. Troca feita por modelo fixo ou regra é decisão do
  admin e passa. `mode: all` libera tudo; `list`/`pattern` exigem o modelo na lista e o combo em `combos` (vazio = nenhum).
- **Seletor** nunca fura o escopo: conta nomeada fora do escopo sai com "fora do escopo da chave". Seletor ou
  `X-MR-Strategy` exigem `clientSelect` na chave.
- **Imagem sem visão e contexto pequeno** excluem a candidata SEMPRE (não só por regra): é a correção do 9router que
  trocava de modelo calado. Modelo fora do catálogo passa (capacidade desconhecida).
- **JSON schema no pedido** (`garanteSchema`, injetado: o formato de cada provedor mora no motor do 9router): conta
  que não garante sai com o motivo. Sem candidata e sem NENHUMA conta da rota que garanta = 400 `schema_sem_garantia`
  (esperar não resolve); se quem garante só está em espera, é o 503 de sempre.
- **Pedido de mídia** (`servico`, injetado: quem faz o quê mora no motor do 9router): provedor que não faz o serviço
  sai com o motivo ("não faz embeddings"); nenhum na rota que faça = 400 `servico_sem_provedor`; quem faz só em espera = 503.
- **Orçamento:** `null` = sem teto; `0` = só rotas sem custo por uso; teto estourado + `downgrade` = idem; + `block` = 402.
- **Circuito meio-aberto** serve, mas vai para o fim (sondagem). **Afinidade** de sessão só em estágio `sticky`.
  Assinatura (`kind = 'oauth'`) nasce com afinidade, e a migração de 27/11/2026 ligou nas que já existiam: trocar de
  conta no meio da sessão perde o cache de prompt do provedor. Combo importado herda a do provedor.
- **Falha:** erro do pedido (4xx) devolve na hora; contexto estourado não tenta outra conta com o mesmo modelo; o resto
  tenta a próxima conta do estágio até `tentativas` e só então avança, se o portão incluir a classe.
- **Novas tentativas (`retries` do provedor)** repetem na MESMA conta só erro 5xx (`repeteNaMesmaConta`), com pausa de
  0,5 s × vez e parando se o circuito abrir; tempo esgotado, cota, credencial e contexto passam à próxima conta direto.
- **429 nunca trava a conta por dias:** espera no máximo `cooldownMaxMin` e anota a renovação anunciada; a sondagem
  ativa (`src/server/tarefas/sondagem.ts`) confirma ao fim da espera (o "Resets in 158h" do Antigravity voltou em 30 min).
- 3 falhas seguidas de 5xx/tempo abrem o circuito. 401 (depois de o motor do 9router tentar renovar) = conta com erro
  e circuito aberto, pedindo login. 403 só põe em espera: Copilot devolve 403 para modelo fora do plano.
- **401 por permissão que falta na chave** (`permissaoQueFalta`, 28/11/2026) é tratado como o 403: chave restrita do
  ElevenLabs ("missing the permission voices_read") ou da OpenAI ("Missing scopes: …"). A chave vale; refazer login
  não resolve. `mensagemLegivel` troca o texto do provedor pelo que fazer, no idioma pedido, com o nome da permissão.
- **Texto do motor** (29/11/2026): tudo vem de `src/i18n/pt/motor.ts`, no idioma da foto (`foto.padroes.idioma`). Decisão
  nunca compara texto: conta fora do escopo leva `foraDoEscopo`, passo de regra leva `regraId`.
- **Espera por MODELO** (27/11/2026): cota (429) e 403 põem em espera só o modelo da tentativa (`porModelo` no efeito,
  `Conta.esperasPorModelo`, coluna `Account.modelCooldowns`); a conta segue servindo os outros (Antigravity tem cota
  por família; o 9router faz o mesmo com `modelLock_<modelo>`). Sucesso no modelo desmente a espera dele. A conta
  inteira para só no 401 de credencial, no circuito aberto e na espera que veio do 9router importado.
