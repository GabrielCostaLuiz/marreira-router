---
paths:
  - "src/server/importar/**"
  - "src/app/api/painel/**"
  - "src/app/?painel?/configuracoes/importar.tsx"
  - "tools/importar/**"
---

# Importar um 9router (`src/server/importar/nove-router.ts`)

Lê o `data.sqlite` do 9router 0.5 com o `node:sqlite` (sem dependência nova), monta uma prévia PURA contra o banco de
agora (`planejarImportacao`) e aplica (`aplicarImportacao`) pelos caminhos que já existem: `garantirProvedorDoCatalogo`,
`criarCombo` e `criarChave`. Entradas: painel (Configurações → Importar, rota `POST /api/painel/importar-9router`) e
`ARQUIVO_9ROUTER=… pnpm importar:9router` (projeto `importar` do Vitest, banco do `.env`, só local; `APLICAR=1`).

| Do 9router | Vira aqui |
|---|---|
| `providerConnections.provider` (id do registro) | provedor pelo `prefixo` do catálogo; prefixo ocupado por outro provedor = conta fica de fora |
| `data` da conexão | credencial no cofre SEM o estado de uso (`testStatus`, `backoffLevel`, `modelLock_*`…: `credencialDoMotor`) |
| `name`/`email` | apelido (parte antes do @ quando o nome é e-mail) e identificação; mesma identificação no provedor = "já existe" |
| `isActive = 0` | conta pausada |
| `combos.models` (`alias/modelo`) | um estágio por modelo, na ordem; o `alias` resolve por `itemPeloApelido` (DeepSeek: `deepseek` → `ds/`) |
| `kv customModels` / `disabledModels` | entram / saem da lista de modelos do provedor novo |
| `settings.providerStrategies` | estratégia do provedor novo (`fill-first` → prioridade) |

## Decidido

- **Nada chama provedor nem renova token.** Assinatura importada divide o refresh token com o 9router de origem: a
  prévia avisa (o Codex gira o token; se os dois renovarem, um derruba o outro).
- **Rota, não server action:** o arquivo passa do limite de 1 MB das ações. Sem estado entre prévia e aplicar (o arquivo
  vem de novo e a prévia é refeita com o banco de agora). Arquivo vai para uma pasta temporária própria e é apagado.
- **Proteção da rota:** `executar('roteamento.editar')` + cabeçalho `x-mr-painel: 1` + `Origin` igual ao host
  (`recusaDeOrigem`, em `src/server/painel/rota-do-painel.ts`, a mesma da clonagem de voz). A chave nova só sai para quem
  também tem `chaves.gerenciar`.
- Chaves de API antigas, histórico de uso e provedores compatíveis próprios (`providerNodes`) NÃO vêm (a prévia lista).
- O Vitest 5 esconde `console` de teste que passa: o script usa `--silent=false` para a prévia aparecer.
