---
paths:
  - "src/upstream/elevenlabs.ts"
  - "src/upstream/midia.ts"
  - "src/upstream/cotas.ts"
  - "src/server/proxy/elevenlabs*.ts"
  - "src/server/painel/vozes.ts"
  - "src/lib/vozes.ts"
  - "src/app/?painel?/provedores/?id?/vozes.tsx"
  - "src/app/api/v1/elevenlabs/**"
  - "src/app/api/painel/elevenlabs/**"
---

# ElevenLabs (`el`)

O motor do 9router só faz **fala** e **transcrição** do ElevenLabs (`/v1/audio/speech`, `/v1/audio/transcriptions`).
O resto da API é nosso, em `src/upstream/elevenlabs.ts`. Endereço e cabeçalho vêm do registro do motor
(`apiDoElevenLabs()`, a partir do `ttsConfig`), nunca de `Provider.config`, e a chave da conta vai só no `xi-api-key`.

## Decidido

- **Cota = créditos** (28/11/2026): `lerAssinaturaElevenLabs` lê `GET /v1/user/subscription`, com o `character_count`
  e o `character_limit` do período. Entra em `lerCotaNoProvedor` antes do motor, então vale para a tarefa de 10 min e
  para o "Testar conta". A janela guarda o usado e o total em números (`QuotaWindow.used`/`total`), e o `tier` vira o
  plano da conta. Chave sem `user_read` devolve `semLeitura` com o motivo no idioma pedido, e **nunca "not implemented"**: a
  tarefa de cota guarda esse texto como "provedor sem leitor" e deixaria de ler todas as contas do ElevenLabs.
- **Chave restrita** é um caso real: a de produção nasceu com tudo em "Sem Acesso". Permissão que falta é recusa da
  chave, não da conta (`permissaoQueFalta` em `@/engine/falhas`): espera só o modelo, e a mensagem diz qual liberar.
  Para o "Testar conta", a lista de vozes negada por permissão prova que a chave vale (`semVozes`).
- **Nível da chave do roteador** (`seguranca.elevenlabs`, 28/11/2026): `desligado` (padrão, inclusive nas chaves que
  já existiam), `gerar` (GET em qualquer caminho e POST nos endpoints de geração) e `tudo` (qualquer chamada: clonar e
  apagar vozes, dublagem, agentes). O formulário só mostra a escolha quando a instância tem ElevenLabs.
- **Passagem nativa** (`/v1/elevenlabs/<versão>/<caminho>`, 28/11/2026), em `src/server/proxy/elevenlabs.ts`:
  - **Caminho** montado dos segmentos e conferido (`lerCaminhoElevenLabs`): começa pela versão, sem `.`, `..`,
    segmento vazio ou barra; `chamarElevenLabs` ainda confere que a URL não saiu da origem e usa `redirect: 'manual'`.
  - **Resultado:** 401/403/408/429, 5xx e rede são falha da conta. O resto dos 4xx volta ao cliente como veio (o SDK
    precisa do `detail`), e o 401 por permissão que falta também: a chave vale, e o cliente vê o que liberar.
  - **Troca de conta só na geração** (lista `GERACAO`: fala, transcrição, efeitos, música, troca de voz, isolamento,
    diálogo, alinhamento, prévias de voz). Fora dela, uma tentativa só: um POST que cria algo nunca se repete, e voz,
    dublagem e agente moram numa conta. Com mais de uma conta, fixar pelo `X-MR-Accounts`.
  - **Modelo** `<recurso>` no GET e `<recurso>.<método>` no resto: uma permissão de escrita que falta não trava a
    leitura do mesmo recurso. É o que aparece no registro e no uso diário.
  - **Sem custo no registro** (o ElevenLabs cobra em créditos; a cota mostra). WebSocket não passa: o caminho é pedir a
    URL assinada ou o token de uso único pela passagem e conectar direto.
- **Vozes no painel** (cartão "Vozes" na página do provedor): `listarVozesElevenLabs` (`GET /v1/voices`) e as operações em
  `src/server/painel/vozes.ts`. Só a voz própria se apaga; a pronta é do ElevenLabs. **Dono pelo `is_owner`, não pela
  categoria** (28/11/2026): voz copiada da biblioteca vem com a categoria de quem publicou (`professional`) e
  `is_owner: false`, e aparecia como "clonagem profissional" sua, com lixeira; agora é `library` ("da biblioteca") e o
  painel não a apaga. Sem `is_owner`, vale a categoria (`cloned`, `generated`, `professional`). A
  prévia só vira `<audio>` com endereço `https://`. Toda mudança audita (`conta.voz-*`) e esquece a lista da conta.
  - **Criar por descrição:** `POST /v1/text-to-voice/design` devolve até 3 prévias em base64 (gasta créditos; texto em
    branco = `auto_generate_text`), tocadas por `data:` URL com o tipo filtrado para `audio/*`; a escolhida vira voz por
    `POST /v1/text-to-voice`. As prévias ficam presas à conta que as gerou.
  - **Clonar:** a rota `POST /api/painel/elevenlabs/clonar` (as amostras passam do 1 MB das server actions), com a
    proteção de `src/server/painel/rota-do-painel.ts`, repassa a `POST /v1/voices/add` sem gravar nada. Exige a marcação
    de autorização do dono da voz (vai na auditoria), 1 a 25 áudios e 50 MB juntos (`src/lib/vozes.ts`, fonte única dos
    limites para o formulário e o servidor; o tamanho declarado é barrado antes de ler o corpo).
