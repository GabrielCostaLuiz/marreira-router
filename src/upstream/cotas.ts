// Leitura da cota das contas pelo motor do 9router (`getUsageForProvider`): Claude (janela de 5 h e semanal), Codex,
// Antigravity e Gemini CLI (por modelo), Copilot, Kiro, GLM, Kimi e outros. Cada leitor devolve as janelas num formato
// próprio; aqui elas viram percentual usado + hora da renovação, o que o motor de roteamento entende. O ElevenLabs
// (créditos) não tem leitor no motor: o nosso mora em `./elevenlabs`.
import type { Idioma } from '@/i18n/idioma';
import { textosDoUpstream } from '@/i18n/upstream';
import { getUsageForProvider, type JanelaDoMotor } from 'open-sse/services/usage.js';
import { lerAssinaturaElevenLabs, UPSTREAM_ELEVENLABS } from './elevenlabs';
import { resetsDaLeitura } from './resets';
import type { ResetsDaConta } from '@/engine/esquemas';
import type { CredenciaisDoMotor } from './index';

/** `usado`/`total`: os números da janela, quando o provedor informa (créditos, pedidos); null = só o percentual. */
export type JanelaLida = { rotulo: string; usadoPct: number; renovaEm: Date | null; usado: number | null; total: number | null };
/** `resets`: undefined = a leitura não falou de resets (fica o que já se sabia); null = a conta não tem o recurso. */
export type CotaLida = { janelas: JanelaLida[]; plano: string | null; resets?: ResetsDaConta | null } | { semLeitura: string };

/** Janela sem percentual calculável (saldo em dólar, gasto do mês) fica de fora: não é cota que acaba. */
export function normalizarJanelas(quotas: Record<string, JanelaDoMotor>): JanelaLida[] {
  const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
  const janelas: JanelaLida[] = [];
  for (const [rotulo, q] of Object.entries(quotas)) {
    if (!q || typeof q !== 'object') continue;
    const restante = numero(q.remainingPercentage);
    const usado = numero(q.used);
    const total = numero(q.total);
    const pct = q.unlimited === true ? 0 : restante !== null ? 100 - restante : usado !== null && total !== null && total > 0 ? (usado / total) * 100 : null;
    if (pct === null) continue;
    // Número abaixo de 1e12 é segundos, como no parseResetTime do motor.
    const renova = typeof q.resetAt === 'number' ? new Date(q.resetAt < 1e12 ? q.resetAt * 1000 : q.resetAt) : typeof q.resetAt === 'string' ? new Date(q.resetAt) : null;
    const emNumeros = q.unlimited !== true && usado !== null && total !== null && total > 0;
    janelas.push({
      rotulo: rotuloDaJanela(rotulo),
      usadoPct: Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10,
      renovaEm: renova && !Number.isNaN(renova.getTime()) ? renova : null,
      usado: emNumeros ? usado : null,
      total: emNumeros ? total : null,
    });
  }
  return janelas;
}

/** Os rótulos comuns em pt-BR; o resto (modelos do Antigravity, "Premium") fica como o provedor chama. */
export function rotuloDaJanela(rotulo: string): string {
  if (/^session( \(5h\))?$/i.test(rotulo)) return 'Janela de 5 h';
  if (/^weekly( \(7d\))?$/i.test(rotulo)) return 'Semanal';
  return rotulo;
}

export async function lerCotaNoProvedor(upstreamId: string, credenciais: CredenciaisDoMotor, idioma: Idioma): Promise<CotaLida> {
  if (upstreamId === UPSTREAM_ELEVENLABS) return lerAssinaturaElevenLabs(credenciais, idioma);
  const r = await getUsageForProvider({ ...credenciais, provider: upstreamId });
  if (!r || !r.quotas || typeof r.quotas !== 'object') return { semLeitura: r?.message ?? textosDoUpstream[idioma].cota.naoInformou };
  const resets = await resetsDaLeitura(upstreamId, r.resetCredits, credenciais);
  return { janelas: normalizarJanelas(r.quotas), plano: typeof r.plan === 'string' ? r.plan : null, resets };
}
