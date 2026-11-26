// Gráficos do protótipo (`js/core/charts.js`), em SVG/HTML puro, renderizados no servidor. Cores dos tokens do
// protótipo (--lamp, --go, --info, --caution, --series-N); texto sempre nas cores de texto, nunca na cor da série.
// Hover: cada balde ou bloco leva um <title>, o tooltip nativo, sem JavaScript.

/** Sparkline de uma série só (a leitura nomeia a série; sem legenda). `rotulos[i]` descreve o balde i no hover. */
export function Faisca({ valores, rotulos, cor = 'var(--lamp)', descricao }: { valores: number[]; rotulos: string[]; cor?: string; descricao: string }) {
  if (valores.length < 2) return null;
  const w = 120;
  const h = 28;
  const max = Math.max(...valores);
  const min = Math.min(...valores);
  const faixa = max - min || 1;
  const passo = w / (valores.length - 1);
  const pontos = valores.map((v, i) => [i * passo, h - 3 - ((v - min) / faixa) * (h - 6)] as const);
  const d = pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [ux, uy] = pontos[pontos.length - 1]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" role="img" aria-label={descricao}>
      <path d={d} fill="none" stroke={cor} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={ux} cy={uy} r={2.4} fill={cor} />
      {valores.map((_, i) => (
        <rect key={i} x={Math.max(0, i * passo - passo / 2)} y={0} width={passo} height={h} fill="transparent">
          <title>{rotulos[i]}</title>
        </rect>
      ))}
    </svg>
  );
}

/** Barras horizontais de uma série (rótulo, trilho, valor). */
export function BarrasHorizontais({ itens, formatar, cor = 'var(--series-1)' }: { itens: Array<{ rotulo: string; valor: number }>; formatar: (v: number) => string; cor?: string }) {
  const max = Math.max(1e-9, ...itens.map((i) => i.valor));
  return (
    <div className="hbars">
      {itens.map((it) => (
        <div key={it.rotulo} className="hbar" title={`${it.rotulo}: ${formatar(it.valor)}`}>
          <div className="hbar__label">{it.rotulo}</div>
          <div className="hbar__track">
            <span style={{ width: `${it.valor > 0 ? Math.max(1.5, (it.valor / max) * 100) : 0}%`, background: cor }} />
          </div>
          <div className="hbar__value">{formatar(it.valor)}</div>
        </div>
      ))}
    </div>
  );
}

export type BlocoDeDisponibilidade = 'ok' | 'warn' | 'hold' | 'down' | 'off';
export const ESTADO_DO_BLOCO: Record<BlocoDeDisponibilidade, string> = {
  ok: 'Normal',
  warn: 'Degradado',
  hold: 'Em espera (cota)',
  down: 'Fora do ar',
  off: 'Sem tráfego',
};

/** Faixa de disponibilidade: um bloco por intervalo (48 de 30 min = 24 h). `rotulos[i]` = o horário do bloco. */
export function FaixaDeDisponibilidade({ blocos, rotulos, descricao }: { blocos: BlocoDeDisponibilidade[]; rotulos: string[]; descricao: string }) {
  return (
    <div className="uptime" role="img" aria-label={descricao}>
      {blocos.map((b, i) => (
        <span key={i} className={`uptime__c uptime__c--${b}`} title={`${rotulos[i]} · ${ESTADO_DO_BLOCO[b]}`} />
      ))}
    </div>
  );
}
