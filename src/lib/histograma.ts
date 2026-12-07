// Histograma de latência do resumo diário (`StatsDaily.latencyHist`). Não dá para somar o p95 de dois dias, e guardar cada
// latência é justamente o que a retenção do registro existe para não fazer: guarda-se QUANTOS pedidos caíram em cada faixa,
// e o p95 de qualquer período sai de somar as faixas dos dias e interpolar dentro da faixa onde o percentil cai.
//
// Fonte única das faixas. A migração `resumo_diario` repete estes limites no `width_bucket` do preenchimento: mudar um
// limite aqui exige uma migração que recalcule o que já foi gravado (as contagens antigas ficariam nas faixas erradas).

/** Limites das faixas, em ms. A faixa `i` vai de `LIMITES[i - 1]` (inclusive) até `LIMITES[i]` (exclusive). */
export const LIMITES_DE_LATENCIA_MS = [50, 100, 200, 400, 800, 1500, 3000, 6000, 10_000, 20_000, 40_000, 80_000, 160_000] as const;

/** 14 faixas: uma antes do primeiro limite, uma entre cada par e a aberta, de 160 s para cima. */
export const FAIXAS_DE_LATENCIA = LIMITES_DE_LATENCIA_MS.length + 1;

/** Em que faixa uma latência cai: quantos limites ela já alcançou. Latência negativa ou inválida vale a primeira. */
export function faixaDe(ms: number): number {
  if (!(ms > 0)) return 0;
  let faixa = 0;
  while (faixa < LIMITES_DE_LATENCIA_MS.length && ms >= LIMITES_DE_LATENCIA_MS[faixa]!) faixa++;
  return faixa;
}

export const histogramaVazio = (): number[] => new Array<number>(FAIXAS_DE_LATENCIA).fill(0);

/** Soma faixa a faixa. Lista curta (linha antiga, `null` do banco) vale como zeros nas faixas que faltam. */
export function somarHistogramas(a: readonly number[] | null | undefined, b: readonly number[] | null | undefined): number[] {
  return Array.from({ length: FAIXAS_DE_LATENCIA }, (_, i) => (a?.[i] ?? 0) + (b?.[i] ?? 0));
}

export const totalDoHistograma = (hist: readonly number[] | null | undefined): number => (hist ?? []).reduce((s, n) => s + n, 0);

/**
 * O percentil `p` (0 a 1) em ms, interpolado de forma linear dentro da faixa onde ele cai: é uma APROXIMAÇÃO (erra no
 * máximo a largura da faixa) e a tela a marca como tal. Sem pedido nenhum, `null` (nunca zero no lugar de "não sei").
 * Na faixa aberta (160 s ou mais) não há limite de cima para interpolar: vale o limite de baixo, o mínimo que ela garante.
 */
export function percentilDoHistograma(hist: readonly number[] | null | undefined, p: number): number | null {
  const total = totalDoHistograma(hist);
  if (!total) return null;
  const alvo = Math.min(Math.max(p, 0), 1) * total;
  let antes = 0;
  for (let faixa = 0; faixa < FAIXAS_DE_LATENCIA; faixa++) {
    const nela = hist?.[faixa] ?? 0;
    if (nela > 0 && antes + nela >= alvo) {
      const de = faixa === 0 ? 0 : LIMITES_DE_LATENCIA_MS[faixa - 1]!;
      const ate = LIMITES_DE_LATENCIA_MS[faixa];
      return ate === undefined ? de : de + ((alvo - antes) / nela) * (ate - de);
    }
    antes += nela;
  }
  return LIMITES_DE_LATENCIA_MS[LIMITES_DE_LATENCIA_MS.length - 1]!;
}
