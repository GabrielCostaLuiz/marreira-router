// Liveness + readiness do `GET /api/health`. O corpo é fixo e estável (monitores validam `$.status == "ok"`): sem
// versão, host, tabela nem mensagem de erro, para não entregar nada a quem bate de fora.
import { db } from '@/server/db';

export type CorpoDaSaude = {
  status: 'ok' | 'erro';
  db: 'up' | 'down';
  uptime: number;
  timestamp: string;
};

export type DependenciasDaSaude = {
  /** Teste barato do banco. Padrão: `SELECT 1`. */
  pingBanco?: () => Promise<unknown>;
  /** Tempo máximo do teste do banco, em ms. */
  limiteMs?: number;
  agora?: () => Date;
};

const LIMITE_PADRAO_MS = 3_000;

function comLimite<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const estouro = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new Error(`sem resposta em ${ms} ms`)), ms);
  });
  return Promise.race([promessa, estouro]).finally(() => clearTimeout(relogio));
}

export async function verificarSaude(dep: DependenciasDaSaude = {}): Promise<{ http: 200 | 503; corpo: CorpoDaSaude }> {
  const ping = dep.pingBanco ?? (() => db().$queryRaw`SELECT 1`);
  let banco: CorpoDaSaude['db'] = 'up';
  try {
    await comLimite(ping(), dep.limiteMs ?? LIMITE_PADRAO_MS);
  } catch {
    banco = 'down';
  }
  const corpo: CorpoDaSaude = {
    status: banco === 'up' ? 'ok' : 'erro',
    db: banco,
    uptime: Math.round(process.uptime()),
    timestamp: (dep.agora?.() ?? new Date()).toISOString(),
  };
  return { http: banco === 'up' ? 200 : 503, corpo };
}
