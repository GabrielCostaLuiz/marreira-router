---
paths:
  - "src/server/tarefas/**"
  - "src/instrumentation.ts"
---

# Tarefas de fundo (`src/server/tarefas/`)

Rodam no mesmo processo do servidor, ligadas uma vez pelo `instrumentation.ts` (registro no `globalThis`: o Next pode
carregar o módulo mais de uma vez). Tarefa nova = uma entrada em `TAREFAS` (`index.ts`) com intervalo e primeira
execução; nunca duas execuções da mesma ao mesmo tempo, timers com `unref()`, erro vira log (área `tarefas`).

| Tarefa | O que faz |
|---|---|
| `faxina-do-registro` (`faxina.ts`, de hora em hora) | apaga `RequestLog` (e as tentativas, em cascata) mais velho que `security.retentionDays`, em lotes de 5 mil. `UsageDaily` (orçamentos) e `AuditLog` ficam |
| `leitura-de-cota` (`cotas.ts`, a cada 10 min) | lê a cota das contas usadas nos últimos 7 dias pelo leitor do motor (`src/server/cotas.ts` → `lerCotaNoProvedor`) e grava `QuotaWindow` (janela que sumiu é apagada); provedor sem leitor no motor não é consultado de novo no processo |
| `sondagem-de-contas` (`sondagem.ts`, a cada minuto) | quando vence a espera de conta MARCADA pelo executor (429 com renovação anunciada além do teto, ou circuito aberto), manda um pedido mínimo (`ping`, 1 token, sem stream) pelo `chamarConta` do proxy (provedor só de mídia: o teste sem custo dele, `sondarUmaConta`; sem um, a espera vence sozinha): voltou limpa como sucesso; falhou aplica o mesmo efeito de uma requisição (`aplicarResultadoDaSonda`, o mesmo do "Testar conta") |
| `renovacao-de-tokens` (`renovacao.ts`, a cada 5 min) | renova o token de quem o executor do provedor diz que precisa (antecedência própria; Codex também pela idade do refresh token), uma conta por vez, com a MESMA trava por conta do proxy (`renovarSePreciso`) |

## Decidido

- **Desligamento** (`src/server/desligamento.ts`, ligado no `instrumentation.ts`): no SIGTERM as tarefas param
  (`pararTarefas`: nenhuma rodada nova; no deploy sem queda o container novo já renova os tokens), o registro e o estado
  das contas gravam na hora, e o `process.exit` do Next espera a última gravação (até 5 s). A instrumentação roda
  numa cópia própria de cada módulo: a fila do registro e o estado das contas só são os MESMOS do proxy porque moram
  em `unicoNoProcesso`/`globalThis` (`src/server/unico.ts`). Tarefa nova que guarde algo em memória segue o mesmo caminho.

- **Retenção mínima de 7 dias no painel**: a Visão geral tem período de 7 dias e leria um buraco. O esquema do motor
  aceita 1 (teste e caso extremo), a tela não.
- **A renovação só pega conta que ESTE roteador usou nos últimos 7 dias** (`lastUsedAt`, que o importador não traz).
  Conta importada e nunca usada aqui continua sendo do 9router de onde veio: renovar daqui giraria o refresh token e
  deslogaria o outro lado (é o que protege as contas reais do banco de dev). Conta parada renova na próxima requisição.
- **Sondagem só de conta marcada, e a marca é da memória:** existe só para conta que falhou AQUI (tráfego deste
  roteador), sai no primeiro sucesso ou quando o admin mexe na conta (`redefinir`). 429 curto não é sondado (o tráfego
  volta sozinho); 401 vira "pede login" e sai (o de permissão que falta na chave, não: só espera o modelo). Erro do pedido de teste (400) conta como volta: o provedor atendeu.
- **Falha adia a conta** 15 min, 30, 60 e então 2 h (na memória do processo), para um refresh token recusado não virar
  uma chamada ao provedor a cada rodada. O token atual fica de pé; o proxy segue tentando com ele e trata o 401.
