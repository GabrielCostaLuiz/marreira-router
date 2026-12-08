---
paths:
  - "vendor/**"
  - "src/upstream/**"
  - "scripts/sync-9router.mjs"
  - "tools/aliases-do-tsconfig.ts"
---

# Motor do 9router (`vendor/9router/` + `src/upstream/`)

O motor de tradução e de provedores é o `open-sse` do 9router (MIT), copiado em `vendor/9router/` com o **mesmo
layout do upstream**: os imports relativos dele (`../../src/mitm/...`) dependem disso. Versão e commit em
`vendor/9router/UPSTREAM.json`.

## Regras

- **Nunca editar `vendor/9router/` à mão.** Atualizar = `node scripts/sync-9router.mjs --ref <tag>` (lista `COPIAR`
  no script é a fonte única do que entra). Correção no código do upstream = arquivo novo em `vendor/patches/NNN-*.patch`
  (gerar com `git diff --no-index --no-prefix a/<arq> b/<arq>`, caminhos relativos a `vendor/9router/`); o sync aplica
  em ordem e FALHA se um patch não encaixar mais. Comportamento nosso = adaptador em `src/upstream/shims/`.
- **Rodar o sync com o shell FORA de `vendor/`**: no Windows, pasta que é diretório atual de um processo não pode ser
  apagada (EPERM no meio da cópia). O script é idempotente: rodar de novo resolve.
- Código do app importa o motor **só pela fachada** `@/upstream` (`src/upstream/index.ts`), que define a pasta de dados
  ANTES de o motor carregar. Sem isso o motor escreve em `~/.9router`, a pasta de um 9router instalado na máquina.
- **Catálogo de provedores do painel** = `src/upstream/catalogo.ts`, lido do registro do motor (fonte única: provedor
  novo chega pelo sync). O que o painel ainda não conecta (fluxo de login próprio, cookie, formulário de nuvem) fica no catálogo com o
  motivo em `pendente`. Provedor que só repassa (OpenRouter) não lista modelo de texto: serve pelo prefixo explícito.
  Os modelos de FALA de provedor só de mídia vêm do `TTS_MODELS_CONFIG` do motor (`config/ttsModels.js`): o
  `ttsConfig.models` do registro traz só o padrão (no ElevenLabs, 1 de 6). Cada modelo de mídia leva `servico` (fala ou
  transcrição, `servicoDoModelo`). Provedor SÓ de mídia (sem `llm` em `serviceKinds`) entra um a um em `MIDIA_CONFERIDA`, conferido de ponta a ponta
  (rota, teste sem custo, sondagem): hoje só o ElevenLabs (`el`), testado pela lista de vozes (`testarSemCusto`, em
  `src/upstream/midia.ts`, sem o cache de 24 h do motor). Os outros 38 (Deepgram, Voyage, Stability…) ficam fora até lá.
- **Catálogo de MODELOS** (tabela `Model`) se completa pelo motor: `referenciaDoModelo` lê `getPricingForModel` e
  `getCapabilitiesForModel`; `src/server/catalogo.ts` cria só o que falta e só com preço conhecido (sem preço, o custo
  fica "sem preço", nunca zero inventado) e nunca sobrescreve. Roda ao conectar, criar compatível e ajustar provedor.
- Aliases que o motor usa (`open-sse/*`, `@/lib/usageDb.js`, `@/lib/dataDir.js`, `open`, `ora`, `chalk`…) moram nos
  `paths` do `tsconfig.json` (fonte única). O Vitest os deriva de lá (`tools/aliases-do-tsconfig.ts`), porque o
  `tsconfigPaths` do Vite não vale para arquivos fora do `include` (o `vendor/` é excluído do typecheck).
- **Logotipos dos provedores**: o sync copia `public/providers` do upstream para `public/logos/` (servido em `/logos/`, fora
  do login no `src/proxy.ts`, levado à imagem pelo Dockerfile) e gera `src/lib/logos-dos-provedores.json` (prefixo do
  provedor → arquivo; o prefixo de um nunca pega o logotipo de outro). Não editar nenhum dos dois à mão; o guarda é
  `src/lib/selos.test.ts`.
- Depois de qualquer sync: `pnpm test` (suíte de contrato `src/upstream/contrato.test.ts`, contra o provedor de mentira
  `src/upstream/teste/provedor-falso.ts`) **e** `pnpm build` (o bundler acha coisas que o Vitest não acha).

## Armadilhas já pagas

- **Build com webpack, não Turbopack** (`next dev/build --webpack`, como o próprio 9router). O Turbopack avalia
  `new Worker(path.join(process.cwd(), …))` do `deepseek-pow.js` em tempo de build: com o caminho fixo, falha porque
  o arquivo mora em `vendor/`; com caminho variável, tenta empacotar o projeto inteiro.
- `vendor/9router/package.json` **sem** `"type": "module"`: `src/mitm/antigravityIdeVersion.js` é CommonJS e, forçado
  como ESM, vira "módulo sem exports".
- **Lista ao vivo de modelos** (`src/upstream/modelos-ao-vivo.ts`): o motor não tem pronta. Endereço = `modelsUrl` do
  registro, senão o `validateUrl` quando ele É a rota de modelos (o de saldo/uso não serve), senão derivado do endereço de
  conversa do executor (`/chat/completions`, `/responses`, `/messages` → `/models`; Gemini → `/models`; Ollama → `/api/tags`).
  Autenticação pelo `buildHeaders` do executor, nunca montada à mão. Em 27/11/2026: 77 dos 90 provedores de conversa têm
  lista; Antigravity, Gemini CLI, Kiro, Cursor e outros 9 ficam só com o catálogo. O provedor de mentira responde `GET /v1/models`.
  Provedor só de mídia (ElevenLabs) não tem executor de conversa: `listaDeMidia` usa `/v1/models` na raiz da API do
  `ttsConfig`, com a chave no `authHeader` dele (`xi-api-key`); a resposta vem com `model_id`, e o que só converte voz
  (`can_do_text_to_speech: false`) fica de fora.
- **Leitura de cota** (`src/upstream/cotas.ts`): `getUsageForProvider` do motor; cada leitor devolve um formato
  (percentual restante, usado/total, ilimitada) e `normalizarJanelas` reduz a percentual usado + renovação, e guarda
  o usado e o total em números quando vierem. Número de renovação abaixo de 1e12 é SEGUNDOS (regra do motor). Saldo
  em dólar e gasto do mês ficam de fora (não é cota). O ElevenLabs não tem leitor no motor: o nosso está em
  `.claude/rules/elevenlabs.md`.
- **Login das assinaturas** (`src/upstream/oauth.ts` + `src/server/painel/login-oauth.ts`): o motor monta a URL, troca o
  código e conduz o código de dispositivo; o resto é nosso. Os client ids só aceitam retorno em `localhost`: o retorno é
  `http://localhost:<porta de MR_URL_PUBLICA>/callback` (Codex: fixo em `localhost:1455/auth/callback`). Painel local =
  a rota `/callback` conclui sozinha; num servidor, a pessoa cola o endereço que não abriu (igual ao 9router). Login em
  andamento fica em memória 15 min, preso a quem começou, com o `state` conferido. Fluxos com peça própria (gitlab, trae,
  windsurf, zed, xai, cursor, kimchi, xiaomi-mimo) ficam fora (`ESPECIAIS`). As listas de quem usa PKCE no código de
  dispositivo vieram do `route.js` do 9router v0.5.123: rever no sync.
- O motor alcança arquivos de login pela CLI (`oauth/services/*.js`, `oauth/utils/ui.js`): por isso `open`, `ora` e
  `chalk` têm adaptadores mudos. Servidor nunca abre navegador.
- **Uso de tokens:** chega pelo `saveRequestUsage` (adaptador `shims/usageDb.ts`) ligado à tentativa por
  AsyncLocalStorage (`comTentativa`), inclusive no fim de stream, depois de a rota já ter respondido.
  - Patch 001: no stream OpenAI o uso real vem DEPOIS do `finish_reason`; sem o patch, a estimativa (chars/4 + 2000)
    vencia o valor real no `Math.max` do `mergeUsage`.
  - Patch 002: estimativa sai marcada (`estimado: true`).
  - Sem stream e sem uso do upstream, o motor **não relata nada**: o executor registra "não relatado", nunca zero.
  - O `usage` devolvido ao CLIENTE leva +2000 tokens (`BUFFER_TOKENS` do 9router, para o cliente compactar antes).
    O registro interno guarda o valor real. Decidido na E4: o cliente segue vendo o valor com a margem (ver `proxy.md`).
- **Saída estruturada (patch 004):** o `applyThinking` apagava o `output_config` inteiro (o `format` junto) e três
  tradutores largavam o schema calados (OpenAI→Claude virava pedido no prompt; OpenAI→Responses e Responses→OpenAI não
  copiavam). O schema para o Claude passa pelo subconjunto dele (sem limites de tamanho, objeto fechado). O executor
  padrão do motor REBAIXA `json_schema` para `json_object` + instrução em `openai-compatible-*`: de propósito, mantido.
- **Cancelamento (patch 005):** o `handleChatCore` não recebia sinal de fora; o `AbortController` dele é interno. O patch
  aceita `signal` e liga ao `handleDisconnect` (aborta o fetch 500 ms depois). Sem isso, prazo vencido ou cliente que
  saiu deixavam o provedor gerando (e cobrando) enquanto a próxima conta já era chamada. Mídia (`chamarMidia`) ainda
  não recebe o sinal.
- **Fala do Gemini (patch 011):** os modelos `*-preview*` de fala podem sair do ar a partir de 18/12/2026. O 3.8 lê o
  texto ao pé da letra (o `Say:` dos preview seria falado) e devolve um WAV pronto, que não leva outro cabeçalho; os
  preview seguem com o prefixo e o PCM cru. A voz vai no modelo (`gemini/gemini-3.8-flash-tts/<voz>`); o campo `voice`
  do pedido é ignorado nesse provedor. Teste: `src/upstream/fala-gemini.test.ts`.
- O motor decide stream por `body.stream !== false`: pedido **sem** o campo vira stream. O executor normaliza
  `stream` pelo endpoint antes de chamar (a spec da OpenAI e da Anthropic dizem `false` por padrão).
- O detalhe que o motor relata traz o corpo do pedido e da resposta: o adaptador DESCARTA (só metadados).
