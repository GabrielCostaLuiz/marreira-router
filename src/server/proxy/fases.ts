// Quanto cada fase do pedido levou dentro do roteador. Volta no `Server-Timing` de quem pede o rastro (`X-MR-Explain`, só
// chave com diagnóstico) e é o que o `pnpm carga` mede. Contar custa um `performance.now()` por fase.

/** Na ordem em que acontecem. `upstream` = do motor até a resposta começar (tradução e provedor). */
export const FASES = ['auth', 'body', 'snapshot', 'tokens', 'budget', 'plan', 'compress', 'copy', 'credential', 'upstream'] as const;
export type Fase = (typeof FASES)[number];

export function cronometro(agora: () => number = () => performance.now()) {
  const inicio = agora();
  const duracoes = new Map<Fase, number>();
  let marco = inicio;
  const somar = (fase: Fase, ms: number) => void duracoes.set(fase, (duracoes.get(fase) ?? 0) + ms);
  return {
    /** Fecha a fase que vinha correndo desde a anterior. */
    fechar(fase: Fase) {
      const t = agora();
      somar(fase, t - marco);
      marco = t;
    },
    /** Mede um trecho síncrono, somando ao que a fase já levou (cada tentativa repete as dela). */
    medir<T>(fase: Fase, trecho: () => T): T {
      const t = agora();
      try {
        return trecho();
      } finally {
        somar(fase, agora() - t);
      }
    },
    somar,
    agora,
    /** `auth;dur=0.4, body;dur=3.1, …, total;dur=12.7` (ms). */
    cabecalho: () => [...FASES.flatMap((f) => (duracoes.has(f) ? [[f, duracoes.get(f)!] as const] : [])), ['total', agora() - inicio] as const].map(([nome, ms]) => `${nome};dur=${ms.toFixed(1)}`).join(', '),
  };
}
export type Cronometro = ReturnType<typeof cronometro>;
