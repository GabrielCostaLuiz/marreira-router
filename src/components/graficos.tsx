// Gráficos do protótipo (`js/core/charts.js`), em SVG/HTML puro, renderizados no servidor. Cores dos tokens do
// protótipo (--lamp, --go, --info, --caution, --series-N); texto sempre nas cores de texto, nunca na cor da série.
// Hover: cada balde ou bloco leva um <title>, o tooltip nativo, sem JavaScript.
import { textosDasPecas } from '@/i18n/pecas';
import { textosDe } from '@/i18n/servidor';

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

/** Faixa de disponibilidade: um bloco por intervalo (48 de 30 min = 24 h). `rotulos[i]` = o horário do bloco. */
export async function FaixaDeDisponibilidade({ blocos, rotulos, descricao }: { blocos: BlocoDeDisponibilidade[]; rotulos: string[]; descricao: string }) {
  const { bloco } = (await textosDe(textosDasPecas)).grafico;
  return (
    <div className="uptime" role="img" aria-label={descricao}>
      {blocos.map((b, i) => (
        <span key={i} className={`uptime__c uptime__c--${b}`} title={`${rotulos[i]} · ${bloco[b]}`} />
      ))}
    </div>
  );
}

/**
 * Linhas no tempo (até 3 séries, mesmo eixo). A área do gráfico é SVG esticado (linhas sem deformar o traço); o texto
 * dos eixos e a legenda são HTML, para não encolher com a largura. Balde sem dado (`null`) quebra a linha. Hover: uma
 * coluna invisível por balde com todos os valores no <title>.
 */
export async function Linhas({
  series,
  rotulosX,
  titulosX,
  formatar,
  descricao,
  altura = 180,
}: {
  series: Array<{ rotulo: string; cor: string; valores: Array<number | null> }>;
  /** Rótulo curto no eixo (só alguns aparecem). */
  rotulosX: string[];
  /** Rótulo completo do balde no hover. */
  titulosX: string[];
  formatar: (v: number) => string;
  descricao: string;
  altura?: number;
}) {
  const t = (await textosDe(textosDasPecas)).grafico;
  const n = rotulosX.length;
  const todos = series.flatMap((s) => s.valores.filter((v): v is number => v !== null));
  if (!todos.length) return <p className="t-sm t-faint">{t.semDados}</p>;
  const bruto = Math.max(...todos);
  // Teto "redondo" para as linhas de grade (1, 2 ou 5 vezes uma potência de 10).
  const ordem = 10 ** Math.floor(Math.log10(bruto || 1));
  const teto = [1, 2, 5, 10].map((m) => m * ordem).find((degrau) => degrau >= bruto) ?? bruto;
  const w = 100;
  const x = (i: number) => (n === 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number) => altura - (v / teto) * altura;
  const caminho = (valores: Array<number | null>) =>
    valores
      .map((v, i) => (v === null ? null : `${i === 0 || valores[i - 1] === null ? 'M' : 'L'}${x(i).toFixed(2)} ${y(v).toFixed(1)}`))
      .filter(Boolean)
      .join(' ');
  // Ponto isolado (vizinhos sem dado) não forma linha: vira um ponto (segmento quase nulo com ponta redonda).
  const isolados = (valores: Array<number | null>) =>
    valores
      .map((v, i) => (v !== null && (valores[i - 1] ?? null) === null && (valores[i + 1] ?? null) === null ? `M${x(i).toFixed(2)} ${y(v).toFixed(1)} l0.001 0` : null))
      .filter(Boolean)
      .join(' ');
  const grades = [0, 0.5, 1].map((f) => teto * f);
  const passo = Math.max(1, Math.ceil(n / 6));
  return (
    <div className="linhas">
      <div className="legend" aria-hidden="true">
        {series.map((s) => (
          <span key={s.rotulo}>
            <i style={{ background: s.cor, height: 3 }} />
            {s.rotulo}
          </span>
        ))}
      </div>
      <div className="linhas__plot">
        <div className="linhas__y" aria-hidden="true">
          {[...grades].reverse().map((g) => (
            <span key={g}>{formatar(g)}</span>
          ))}
        </div>
        <svg viewBox={`0 0 ${w} ${altura}`} preserveAspectRatio="none" height={altura} role="img" aria-label={descricao}>
          {grades.map((g) => (
            <line key={g} x1={0} x2={w} y1={y(g)} y2={y(g)} stroke="var(--line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {series.map((s, indice) => (
            <g key={s.rotulo}>
              <path d={caminho(s.valores)} fill="none" stroke={s.cor} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
              {/* Ponto isolado: a primeira série maior, a seguinte por dentro; onde coincidem, as duas continuam à vista. */}
              <path d={isolados(s.valores)} fill="none" stroke={s.cor} strokeWidth={Math.max(4, 10 - indice * 4)} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
            </g>
          ))}
          {rotulosX.map((_, i) => (
            <rect key={i} x={x(i) - w / Math.max(1, n - 1) / 2} y={0} width={w / Math.max(1, n - 1)} height={altura} fill="transparent">
              <title>{`${titulosX[i]} · ${series.map((s) => `${s.rotulo} ${s.valores[i] === null ? t.semDado : formatar(s.valores[i]!)}`).join(' · ')}`}</title>
            </rect>
          ))}
        </svg>
        <span aria-hidden="true" />
        <div className="linhas__x" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {rotulosX.map((r, i) => (
          <span key={i}>{i % passo === 0 ? r : ''}</span>
        ))}
        </div>
      </div>
    </div>
  );
}
