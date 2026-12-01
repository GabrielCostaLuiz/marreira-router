// Resets de limite das assinaturas.
//
// Codex: a leitura de cota diz quantos resets a conta tem guardados, a validade de cada um vem numa segunda chamada e o
// resgate é uma terceira, a mesma do Codex CLI (`wham/rate-limit-reset-credits/consume`). O resgate só acontece a pedido
// de quem está no painel, nunca sozinho. Claude: os resets vêm na leitura de cota e o painel só os MOSTRA, com o atalho
// para o site, que é onde a Anthropic manda usar: o `consumeClaudeResetGrant` do motor fica sem uso de propósito.
// GLM e MiniMax também têm reset, mas o código ainda está em propostas abertas no 9router: esperam chegar pelo sync.
// Decisões do dono do projeto, 01/12/2026.
import { consumeCodexRateLimitResetCredit, getCodexRateLimitResetCredits } from 'open-sse/services/usage.js';
import type { ResetsDaConta } from '@/engine/esquemas';
import type { CredenciaisDoMotor } from './index';

export const UPSTREAM_CODEX = 'codex';
export const UPSTREAM_CLAUDE = 'claude';

/** O resgate é um POST: quem não responde neste prazo fica "sem resposta", e a próxima tentativa repete o mesmo pedido. */
export const PRAZO_DO_RESGATE_MS = 30_000;

type Item = ResetsDaConta['itens'][number];

const texto = (v: unknown) => (typeof v === 'string' && v ? v : null);
const inteiro = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const venceu = (validoAte: string | null, agora: number) => validoAte !== null && Date.parse(validoAte) <= agora;

/** O bloco `resetCredits` do Claude como o motor o entrega (`parseClaudeResetGrants`): só o que dá para usar. */
function doClaude(informado: object, agora: number): ResetsDaConta {
  const concessoes = (informado as { grants?: unknown }).grants;
  const itens: Item[] = [];
  for (const g of Array.isArray(concessoes) ? (concessoes as Array<Record<string, unknown>>) : []) {
    const item = { quantos: inteiro(g.resetsLeft), validoAte: texto(g.endsAt), limpa: Array.isArray(g.clears) ? g.clears.filter((x): x is string => typeof x === 'string') : [] };
    if (item.quantos > 0 && g.paused !== true && !venceu(item.validoAte, agora)) itens.push(item);
  }
  return { disponiveis: itens.reduce((n, i) => n + i.quantos, 0), itens };
}

/** A validade de cada reset do Codex vem de outra chamada. Se ela falhar, fica a quantidade, sem validade. */
async function doCodex(informado: object, credenciais: CredenciaisDoMotor): Promise<ResetsDaConta> {
  const quantos = inteiro((informado as { availableCount?: unknown }).availableCount);
  if (!quantos || !credenciais.accessToken) return { disponiveis: quantos, itens: [] };
  try {
    const lista = await getCodexRateLimitResetCredits(credenciais.accessToken, null, credenciais.providerSpecificData);
    const itens = lista.credits.filter((c) => c.status === 'available').map((c) => ({ quantos: 1, validoAte: c.expiresAt, limpa: [] }));
    return { disponiveis: quantos, itens };
  } catch {
    return { disponiveis: quantos, itens: [] };
  }
}

/** O que a leitura de cota diz sobre resets: undefined = não falou deles; null = a conta não tem o recurso. */
export async function resetsDaLeitura(upstreamId: string, informado: unknown, credenciais: CredenciaisDoMotor, agora = Date.now()): Promise<ResetsDaConta | null | undefined> {
  if ((upstreamId !== UPSTREAM_CODEX && upstreamId !== UPSTREAM_CLAUDE) || informado === undefined) return undefined;
  if (!informado || typeof informado !== 'object') return null;
  return upstreamId === UPSTREAM_CODEX ? doCodex(informado, credenciais) : doClaude(informado, agora);
}

/**
 * `resetado` e `ja-aceito` (o mesmo pedido, aceito antes) liberam a conta. `nada-a-resetar` e `sem-reset` não gastam.
 * `recusado` = o provedor recusou ESTE pedido (4xx). `incerto` = não dá para saber se gastou: repetir com o mesmo id.
 */
export type ResultadoDoResgate = 'resetado' | 'ja-aceito' | 'nada-a-resetar' | 'sem-reset' | 'recusado' | 'incerto';
/** `janelas`: quantos limites o provedor disse ter restaurado. `status`/`detalhe`: o que ele respondeu, para o modal. */
export type Resgate = { resultado: ResultadoDoResgate; janelas: number; status: number | null; detalhe: string | null };

function classificar(r: Awaited<ReturnType<typeof consumeCodexRateLimitResetCredit>>): ResultadoDoResgate {
  // Antes do `ok`: o motor dá ok a qualquer resposta com limite restaurado, e o repetido precisa ser dito como tal.
  if (r.code === 'already_redeemed') return 'ja-aceito';
  if (r.ok) return 'resetado';
  if (r.code === 'nothing_to_reset') return 'nada-a-resetar';
  if (r.code === 'no_credit') return 'sem-reset';
  // 408 e 409 (demorou, ou há outro igual em curso), 5xx e resposta que não se entende não dizem se o reset foi gasto.
  return r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 409 ? 'recusado' : 'incerto';
}

/** GASTA um reset do Codex. Repetir o mesmo `idDoPedido` não gasta outro. Nunca lança: falha de rede é `incerto`. */
export async function resgatarResetDoCodex(credenciais: CredenciaisDoMotor & { accessToken: string }, idDoPedido: string, prazoMs = PRAZO_DO_RESGATE_MS): Promise<Resgate> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, falhar) => {
    relogio = setTimeout(() => falhar(new Error(`timeout ${prazoMs} ms`)), prazoMs);
  });
  try {
    const r = await Promise.race([consumeCodexRateLimitResetCredit(credenciais.accessToken, idDoPedido, null, credenciais.providerSpecificData), prazo]);
    return { resultado: classificar(r), janelas: r.windowsReset, status: r.status, detalhe: r.message ?? r.code };
  } catch (erro) {
    return { resultado: 'incerto', janelas: 0, status: null, detalhe: (erro as Error).message };
  } finally {
    clearTimeout(relogio);
  }
}
