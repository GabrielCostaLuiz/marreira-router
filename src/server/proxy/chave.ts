// Autenticação da chave de API em `/v1/*` e o gasto dela (para o orçamento). A chave chega em `Authorization:
// Bearer` (OpenAI, Codex, Cursor), `x-api-key` (Anthropic, Claude Code), `x-goog-api-key` (Gemini) ou `xi-api-key`
// (SDK do ElevenLabs). A busca é pelo HMAC no índice único; o resultado fica num cache curto para não ir ao banco a
// cada requisição.
import type { Chave } from '@/engine/tipos';
import { pareceChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { chaveDoBanco } from '@/server/foto';
import { unicoNoProcesso } from '@/server/unico';

const VALIDADE_MS = 15_000;
export const LIMITE_DO_CACHE = 5_000;
// Um por processo (ver `unico.ts`): quem revoga é a ação do painel, e quem autentica é o proxy, noutra cópia deste
// módulo. Com um mapa por cópia, a chave revogada seguia valendo no proxy até o prazo vencer.
const { cache, gastos, gastoPendente } = unicoNoProcesso('chaves-do-proxy', () => ({
  cache: new Map<string, { chave: Chave | null; ate: number }>(),
  gastos: new Map<string, { diaUsd: number; mesUsd: number; ate: number }>(),
  /** Gasto ainda não descarregado no UsageDaily (o registro grava em lote): somado ao que veio do banco. */
  gastoPendente: new Map<string, number>(),
}));

export function extrairChave(headers: Headers): string | null {
  const autorizacao = headers.get('authorization');
  if (autorizacao?.toLowerCase().startsWith('bearer ')) return autorizacao.slice(7).trim();
  return headers.get('x-api-key')?.trim() || headers.get('x-goog-api-key')?.trim() || headers.get('xi-api-key')?.trim() || null;
}

export type ResultadoDaAutenticacao = { chave: Chave } | { erro: 'ausente' | 'invalida' };

export async function autenticar(headers: Headers, agora = Date.now()): Promise<ResultadoDaAutenticacao> {
  const valor = extrairChave(headers);
  if (!valor) return { erro: 'ausente' };
  if (!pareceChaveDeApi(valor)) return { erro: 'invalida' };
  const hash = cofre().hashDaChaveDeApi(valor);
  const emCache = cache.get(hash);
  if (emCache && emCache.ate > agora) return emCache.chave ? { chave: emCache.chave } : { erro: 'invalida' };

  const linha = await db().apiKey.findUnique({ where: { hash } });
  let chave: Chave | null = null;
  if (linha) {
    // Rotação com janela de troca: o valor anterior (linha revogada) segue valendo até `graceUntil`.
    const naJanelaDeTroca = linha.status === 'revoked' && linha.graceUntil !== null && linha.graceUntil.getTime() > agora;
    if (naJanelaDeTroca && linha.rotatedFromId) {
      // Valor anterior de uma chave rotacionada: autentica COMO a chave (mesmo id, escopo, limites e orçamento).
      // Revogar a chave principal derruba junto o valor anterior.
      const principal = await db().apiKey.findUnique({ where: { id: linha.rotatedFromId } });
      chave = principal?.status === 'active' ? chaveDoBanco(principal) : null;
    } else chave = chaveDoBanco({ ...linha, status: naJanelaDeTroca ? 'active' : linha.status });
  }
  cache.set(hash, { chave, ate: agora + VALIDADE_MS });
  if (cache.size > LIMITE_DO_CACHE) {
    for (const [k, v] of cache) if (v.ate <= agora) cache.delete(k);
    // Chaves inválidas (bem formadas) chegando aos milhares em 15 s: o mapa não cresce sem teto. Sai a mais antiga.
    for (const k of cache.keys()) {
      if (cache.size <= LIMITE_DO_CACHE) break;
      cache.delete(k);
    }
  }
  return chave ? { chave } : { erro: 'invalida' };
}

/** Quem altera ou revoga uma chave chama isto (o cache curto não pode segurar uma revogação). */
export function esquecerChaves(): void {
  cache.clear();
}

function inicioDoDiaEDoMes(agora: number, fuso: string): { dia: string; mes: string } {
  const data = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(agora));
  return { dia: data, mes: `${data.slice(0, 7)}-01` };
}

export async function gastoDaChave(chaveId: string, fuso: string, agora = Date.now()): Promise<{ diaUsd: number; mesUsd: number }> {
  const emCache = gastos.get(chaveId);
  const pendente = gastoPendente.get(chaveId) ?? 0;
  if (emCache && emCache.ate > agora) return { diaUsd: emCache.diaUsd + pendente, mesUsd: emCache.mesUsd + pendente };
  const { dia, mes } = inicioDoDiaEDoMes(agora, fuso);
  const [hoje, noMes] = await Promise.all([
    db().usageDaily.aggregate({ where: { keyId: chaveId, day: new Date(`${dia}T00:00:00Z`) }, _sum: { costUsd: true } }),
    db().usageDaily.aggregate({ where: { keyId: chaveId, day: { gte: new Date(`${mes}T00:00:00Z`) } }, _sum: { costUsd: true } }),
  ]);
  const valor = { diaUsd: Number(hoje._sum.costUsd ?? 0), mesUsd: Number(noMes._sum.costUsd ?? 0), ate: agora + VALIDADE_MS };
  gastos.set(chaveId, valor);
  gastoPendente.delete(chaveId);
  return { diaUsd: valor.diaUsd, mesUsd: valor.mesUsd };
}

export function somarGastoPendente(chaveId: string, usd: number): void {
  if (usd > 0) gastoPendente.set(chaveId, (gastoPendente.get(chaveId) ?? 0) + usd);
}

export { inicioDoDiaEDoMes };
