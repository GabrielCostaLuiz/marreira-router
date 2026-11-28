---
paths:
  - "src/upstream/elevenlabs.ts"
  - "src/upstream/midia.ts"
  - "src/upstream/cotas.ts"
  - "src/server/proxy/elevenlabs*.ts"
  - "src/server/painel/vozes.ts"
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
  plano da conta. Chave sem `user_read` devolve `semLeitura` com o motivo em pt-BR, e **nunca "not implemented"**: a
  tarefa de cota guarda esse texto como "provedor sem leitor" e deixaria de ler todas as contas do ElevenLabs.
- **Chave restrita** é um caso real: a de produção nasceu com tudo em "Sem Acesso". Permissão que falta é recusa da
  chave, não da conta (`permissaoQueFalta` em `@/engine/falhas`): espera só o modelo, e a mensagem diz qual liberar.
  Para o "Testar conta", a lista de vozes negada por permissão prova que a chave vale (`semVozes`).
- **Nível da chave do roteador** (`seguranca.elevenlabs`, 28/11/2026): `desligado` (padrão, inclusive nas chaves que
  já existiam), `gerar` (GET em qualquer caminho e POST nos endpoints de geração) e `tudo` (qualquer chamada: clonar e
  apagar vozes, dublagem, agentes). O formulário só mostra a escolha quando a instância tem ElevenLabs.
