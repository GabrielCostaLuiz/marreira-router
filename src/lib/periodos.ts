// Os períodos das estatísticas do painel (Visão geral, provedor, rota e chave). Puro: vale no servidor e no cliente.
//
// Duas fontes, por causa da retenção do registro (`security.retentionDays`, 14 dias por padrão):
//   - `registro`: 1 h, 24 h e 7 dias saem do `RequestLog`: exato, p95 de verdade, balde de hora;
//   - `resumo`: 30 dias, 90 dias e "tudo" saem do `StatsDaily` (um dia por linha, para sempre): p95 aproximado, balde de dia.

export const PERIODOS = ['1h', '24h', '7d', '30d', '90d', 'tudo'] as const;
export type Periodo = (typeof PERIODOS)[number];

export const PERIODO_PADRAO: Periodo = '24h';

// `includes`, não `in`: `?periodo=constructor` passava no `in` (herdado de Object) e a página respondia 500.
export const periodoDaUrl = (v: unknown): Periodo => (typeof v === 'string' && (PERIODOS as readonly string[]).includes(v) ? (v as Periodo) : PERIODO_PADRAO);

/** Duração dos períodos de janela corrida (a que o registro lê). "Tudo" e os de dias não têm. */
export const DURACAO_DO_PERIODO = { '1h': 3_600_000, '24h': 86_400_000, '7d': 7 * 86_400_000 } as const;
export type PeriodoDeJanela = keyof typeof DURACAO_DO_PERIODO;

/** Quantos dias do calendário da instância (hoje incluído) cada período de dias cobre. `7d` também, para a fonte `resumo`. */
export const DIAS_DO_PERIODO = { '7d': 7, '30d': 30, '90d': 90 } as const;

export type FonteDoPeriodo = 'registro' | 'resumo';

export const fonteDoPeriodo = (periodo: Periodo): FonteDoPeriodo => (periodo === '1h' || periodo === '24h' || periodo === '7d' ? 'registro' : 'resumo');

/** O endereço da mesma tela no período dado: o padrão fica sem `?periodo=`. */
export const urlDoPeriodo = (base: string, periodo: Periodo): string => (periodo === PERIODO_PADRAO ? base : `${base}?periodo=${periodo}`);

/** "2026-12-07" + n dias, em "2026-12-07" (conta no calendário, sem fuso: o dia da instância já vem escrito). */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Quantos dias de `de` até `ate` (os dois "AAAA-MM-DD"), negativo se `ate` vem antes. */
export function diasEntre(de: string, ate: string): number {
  const ms = (dia: string) => Date.parse(`${dia}T00:00:00Z`);
  return Math.round((ms(ate) - ms(de)) / 86_400_000);
}

/** Máximo de pontos de uma série diária: acima disso ("tudo" com anos de histórico) cada ponto soma vários dias. */
export const PONTOS_DA_SERIE = 90;

/** Quantos dias cada ponto da série soma, para a janela de `dias` dias caber em `PONTOS_DA_SERIE` pontos. */
export const diasPorPonto = (dias: number): number => Math.max(1, Math.ceil(dias / PONTOS_DA_SERIE));
