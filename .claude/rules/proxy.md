---
paths:
  - "src/server/proxy/**"
  - "src/app/api/v1/**"
  - "src/app/api/v1beta/**"
  - "src/upstream/midia.ts"
  - "src/upstream/gemini.ts"
  - "src/server/foto.ts"
  - "src/server/estado.ts"
---

# Proxy `/v1` e `/v1beta` (`src/server/proxy/` + `src/app/api/v1/` + `src/app/api/v1beta/`)

Rota → `executor.ts` (`atender`) → chave (`chave.ts`) → plano (`@/engine/planejar`) → uma chamada a `handleChatCore`
(ou ao serviço de mídia, `chamarMidia` de `src/upstream/midia.ts`) por tentativa → resposta com keep-alive →
`registro.ts` em lote. A foto da instância (`foto.ts`) fica em memória (10 s, ou `invalidarFoto()` de quem grava
config); o estado vivo das contas (`estado.ts`: espera, circuito, rodízio,
afinidade, latência) fica por cima e vai ao banco de forma assíncrona. Credencial NÃO entra na foto: `credenciais.ts`
lê, decifra só na tentativa e renova antes de expirar.

| Arquivo | O que faz |
|---|---|
| `executor.ts` | autentica, planeja, percorre candidatas, decide o avanço, entrega, registra; `chamarConta` é UMA chamada a uma conta (a tentativa e a sondagem em segundo plano); `atender(..., interno)` recebe a chave já resolvida (conversa de teste do painel) |
| `chave.ts` | chave em `Authorization`/`x-api-key`/`x-goog-api-key`, cache de 15 s, janela de troca, gasto do dia/mês |
| `credenciais.ts` | cofre → credencial do motor; renovação antecipada COM TRAVA por conta (a mesma da renovação em segundo plano, em `src/server/tarefas/renovacao.ts`); grava o que o motor renovar |
| `keepalive.ts` | `event: ping` (Anthropic) ou `: keep-alive` (OpenAI) a cada `keepAliveS` de silêncio, só entre eventos |
| `limitador.ts` | rpm, tpm (estimado na entrada) e simultâneas, em memória |
| `registro.ts` | RequestLog + RequestAttempt + UsageDaily (upsert com incremento) a cada 1 s ou 100 itens; último uso e IP da chave |
| `respostas.ts` | erro no formato do cliente (Anthropic em `/v1/messages`, OpenAI no resto) |
| `compressao/` | o compressor: ver `.claude/rules/compressao.md` |
| `pedido-http.ts` | IP do cliente, imagem no corpo, nome do cliente, cabeçalhos X-MR-*, custo |
| `modelos.ts` | `/v1/models`: o planejador decide o que listar (nunca promete o que a rota recusaria) |
| `gemini.ts` | `/v1beta/models/{modelo}:{método}`: modelo e stream vêm do caminho; `:countTokens` estima sem provedor |

## Decidido (não mudar sem motivo novo)

- **`stream` sempre explícito** antes do motor: ausente = `false` (o motor do 9router trata ausente como stream).
- **Troca de conta só antes do primeiro byte:** a decisão sai do resultado de `handleChatCore`, que volta antes do
  corpo. Falha no meio do stream vai ao cliente como está.
- **Cancelar o provedor** (27/11/2026): cada tentativa tem um `AbortController` ligado ao `request.signal` (o Next o
  aborta quando o cliente fecha a conexão) e ao prazo do estágio, e o passa ao motor (patch 005). Cliente que saiu
  encerra o laço com 499 `cliente_desistiu`, sem chamar outra conta e sem contar falha na conta.
- **Prazo do estágio** (`timeoutS`): até a resposta começar, com stream. Sem stream o motor só devolve no fim da
  geração, então o prazo mínimo é 300 s (senão corta resposta longa e paga duas vezes).
- **401/403 do PROVEDOR volta como 503**, nunca 401: o Claude Code acharia que a chave do Marreira Router morreu.
- **Erro do pedido e contexto estourado voltam com a mensagem do provedor como veio**: o "prompt is too long" é o
  que dispara a compactação do Claude Code. Para LER (rastro, último erro da conta, teste no painel) a mensagem passa
  por `mensagemLegivel` (`@/engine/falhas`), que tira o `[429]: {"error":{...}}` do motor e deixa o texto.
- **Sessão da afinidade:** `X-MR-Session` manda; sem ele, a que o motor do 9router deduz (`x-session-id`, metadados
  do Claude Code). É só a chave da afinidade nossa: o motor continua deduzindo a dele para o cache do provedor.
- **Destino interno (SSRF), 27/11/2026:** endereço posto por quem configura (`baseUrl` de compatível, servidor local,
  importado) passa por `problemaNoDestino` (`src/upstream/destino.ts`, sobre o `ssrfGuard` do 9router, com DNS): recusa
  usuário e senha na URL, `#`, e host interno, a não ser liberado em `MR_DESTINOS_INTERNOS`. Confere ao gravar (painel),
  a cada tentativa (`chamarConta`, cache de 60 s) e na lista de modelos (sem seguir redirecionamento).
- **Diagnóstico só com a chave liberada** (`seguranca.diagnostico`, 27/11/2026): `X-MR-Dry-Run` sem ele é 403
  `diagnostico_desligado` (nunca ignorado: a chamada iria ao provedor), e `X-MR-Explain` sem ele só não devolve o rastro.
  O plano do dry-run passa por `planoParaOCliente`: conta fora do escopo da chave não aparece (o Simulador mostra).
- **Estimativa de tokens é de `tamanho.ts`** (29/11/2026), não a do motor: a dele conta o base64 da imagem como texto, e um
  print de 600 KB (165 mil "tokens") deixava o pedido sem conta na rota, pelo contexto. Mídia vale 1.600 fixos. É a mesma
  no planejador, no limitador, no `count_tokens` da Anthropic e no `countTokens` do Gemini.
- **Desempenho se mede antes de mexer** (`pnpm carga`, 29/11/2026): as fases saem de `fases.ts` e voltam no `Server-Timing`
  de quem manda `X-MR-Explain`. Autenticar, foto, orçamento e credencial custam ~0,1 ms cada (já têm cache): não são
  gargalo. O que cresce com o corpo é interpretar o JSON (~3,5 ms/MB), o motor até o provedor (~20 ms/MB) e o compressor (~7 ms/MB
  com os blocos já vistos, 15 a 35 na primeira vez).
- **Cada tentativa recebe a própria cópia das mensagens** (`copiaDasMensagens`, 29/11/2026): o motor muda o corpo no
  lugar. Com o corpo dividido, a segunda conta recebia o pedido já sem a imagem ou o PDF que a primeira não lia.
- **Cabeçalhos que nunca seguem ao provedor:** `authorization`, `x-api-key`, `x-goog-api-key`, `xi-api-key`, `cookie`,
  `x-mr-*` e `x-9router-token-saver`. Na passagem nativa do ElevenLabs vale o contrário: só uma lista permitida segue (`content-type`, `accept`,
  `accept-language`).
- **IP do cliente:** o Next só preenche `X-Forwarded-For` quando o pedido chega sem ele; se o cliente manda, passa
  intacto (medido por HTTP em 26/11/2026). Exposto direto (`MR_PROXIES_CONFIAVEIS=0`) o IP é desconhecido e a chave
  com lista de IPs falha FECHADA, com a mensagem dizendo por quê. Atrás de N proxies, vale o item escrito pelo mais
  externo (`lista[len - N]`).
- **Keep-alive** acompanha os dois últimos bytes ATRAVÉS dos pedaços: o tradutor do motor manda o `\n\n` do fim do
  evento num pedaço separado de 1 byte (foi o que deixou o `/v1/chat/completions` sem ping na primeira versão).
- **Rotação de chave mantém o id:** a chave ganha o valor novo na própria linha (histórico, orçamento e escopo seguem
  nela); o valor anterior vira uma linha revogada com `rotatedFromId` = a chave e `graceUntil`, e `autenticar` a
  troca pela chave principal enquanto a janela vale. Revogar a principal derruba o valor anterior junto.
- **Renovação de token com trava por conta:** Codex e outros giram o refresh token; duas renovações simultâneas com
  o mesmo token fazem o provedor revogar a sessão. Duas travas: a do processo (mapa em memória) e a ENTRE processos
  (`renovarComTravaNoBanco`: `pg_advisory_xact_lock` pela conta, relendo a credencial dentro da trava), para o deploy
  sem queda, em que dois containers ficam de pé juntos. A renovação que o PRÓPRIO motor faz depois de um 401 fica fora
  dela (rara; só se dois processos levarem 401 na mesma conta no mesmo instante).
- **Corpo com teto** (29/11/2026): 64 MB em JSON (`lerObjetoJson`), 100 MB no multipart da transcrição e na passagem
  nativa, lidos por `lerCorpoCru` (`pedido-http.ts`), que recusa pelo tamanho declarado e para de ler ao passar do
  limite. Acima disso, 413 `corpo_grande`. Antes o JSON e o `formData()` liam o que viesse: uma chave válida mandando
  gigabytes ocupava a memória do processo que atende todo mundo. A chave é conferida ANTES de o corpo ser lido.
- **Texto de fora passa por `aceitoPeloBanco` antes de gravar** (`src/server/db.ts`, 29/11/2026): o nome do modelo e o
  User-Agent vêm do cliente, a mensagem de erro vem do provedor. O Postgres recusa o byte nulo (NUL) em texto e em
  JSON, e meio par de emoji (mensagem cortada por `slice`) em JSON; como o lote do registro é UMA transação, um texto
  desses fazia sumir até 100 requisições e o consumo delas, e na conta travava toda gravação do estado até a espera
  do modelo vencer. Vale no `registrar` e na gravação do estado vivo. Se o lote ainda falhar, o registro grava um a
  um e só o recusado se perde (com o banco fora do ar, para nas 3 primeiras).
- **Estado em memória é um por processo** (`src/server/unico.ts`, 29/11/2026): o build do Next compila o servidor em
  três camadas (páginas e rotas, com o proxy; ações do painel; instrumentação, com as tarefas e o desligamento) e cada
  uma recebe a própria cópia de todo módulo. Com variável de topo, `invalidarFoto()` e `esquecerChaves()` chamadas por
  uma ação não alcançavam o proxy (configuração nova só depois de 10 s; chave revogada valendo por mais 15 s), e o
  desligamento gravava uma fila do registro vazia enquanto a do proxy se perdia. Foto, cache de chaves e de
  credenciais (com o `renovando`), limitador, fila do registro e as listas do painel moram em `unicoNoProcesso`; o
  guard `unico.test.ts` reprova `let` e coleção vazia no topo de módulo de `src/server` e `src/upstream`. Em teste
  há uma cópia só: para reproduzir, `vi.resetModules()` + `import()` cria a segunda. O estado interno do motor
  copiado (`vendor/9router`) continua um por camada.
- **Leitura da foto em curso não sobrevive à invalidação:** `invalidarFoto()` troca a geração; a leitura que começou
  antes não vira a foto guardada (ela pode ter lido o banco antes da gravação) e o próximo pedido lê de novo.
- **Uso no registro** é o real; `null` quando o provedor não relatou (nunca zero). Custo: só conta `apikey` cobra
  (`costUsd`); assinatura, grátis e local registram 0 e o equivalente (`equivUsd`) pelo preço do catálogo.
- **O `usage` devolvido AO CLIENTE segue com +2000 tokens** (`BUFFER_TOKENS` do motor): mantido de propósito, é a
  margem para o cliente compactar antes de estourar num provedor de contexto menor. O registro interno é o real.
- **Passagem nativa** (`/v1/elevenlabs/*`, 28/11/2026): `atender(..., nativo)` com o pedido CRU (o corpo fica em bytes,
  até 100 MB, para repetir em outra conta), o modelo `<prefixo>/<recurso>[.<método>]` e a chave planejada com
  `modelos: all` (quem decide o alcance é `seguranca.elevenlabs`). A tentativa é `chamarElevenLabs` no lugar do motor, e
  a entrega é `entregarCru` (stream pedaço a pedaço, sem keep-alive). Detalhes em `.claude/rules/elevenlabs.md`.
- **Mídia** (`/v1/embeddings`, `/v1/images/generations`, `/v1/audio/speech`, `/v1/audio/transcriptions`): mesma rota de
  chave, plano, failover e registro do chat; o serviço por endpoint é `SERVICO_DO_ENDPOINT` e quem o faz,
  `serveOServico` (o mesmo teste do handler do motor). Provedor que não faz fica FORA da rota com o motivo; se nenhum
  faz, 400 `servico_sem_provedor`. Sem `stream`. Só os embeddings relatam uso (tokens de entrada); imagem e áudio
  registram "não relatado". A lista de endpoints roteados é `ENDPOINTS_ROTEADOS` (`src/lib/api-publica.ts`).
- **Gemini** (`/v1beta`): o corpo entra no motor como **Antigravity** (o tradutor dele aceita o corpo Gemini puro e tem
  ida E volta; o de `gemini` não tem a volta `openai→gemini`, e o cliente receberia chunks OpenAI). A resposta sai do
  envelope `{"response": …}` (`src/upstream/gemini.ts`); sem stream, o executor junta os pedaços. O corpo segue sem
  `model` e sem `stream`, e o `Accept` vai como SSE ao motor. **Sem keep-alive**: o SDK do Google lê o stream com
  `/^data: …/` e um comentário no buffer trava a leitura. JSON schema (`responseSchema`) não passa pelo pivô do motor:
  400 `schema_sem_garantia`, nunca sumir calado.
- **JSON schema de saída nunca some calado** (critério 5): o patch 004 do motor leva o schema no campo nativo de cada
  família (`output_config.format` no Claude, `text.format` no Codex, `response_format` na OpenAI); onde não chega
  nativo, a conta fica FORA da rota (`garanteSchema` do `Pedido`, decisão do Paulo em 26/11/2026); sem nenhuma, 400
  `schema_sem_garantia`. Quem serve devolve `X-MR-Schema: nativo`. Quem garante: `src/upstream/saida-estruturada.ts`
  (compatível com OpenAI cadastrado à mão NÃO garante: o motor rebaixa para `json_object`). Ferramenta obrigatória foi
  descartada: Opus 5.5 e Sonnet 5.5 respondem 400 a `tool_choice` forçado.
