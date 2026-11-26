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

## Decidido

- **Retenção mínima de 7 dias no painel**: a Visão geral tem período de 7 dias e leria um buraco. O esquema do motor
  aceita 1 (teste e caso extremo), a tela não.
- **Sem renovação de token de conta importada** enquanto o Paulo não liberar chamadas reais aos provedores.
