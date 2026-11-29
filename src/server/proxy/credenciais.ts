// Credenciais das contas no caminho quente: lidas do banco (cifradas), decifradas só na tentativa, renovadas ANTES de
// expirar e gravadas de volta quando o motor do 9router as renova sozinho (401 → refresh → `onCredentialsRefreshed`).
//
// A renovação tem trava por conta. OpenAI (Codex) e outros GIRAM o refresh token a cada renovação: duas requisições
// renovando ao mesmo tempo com o mesmo token fazem o provedor revogar a sessão inteira (a conta desloga). Com a trava,
// a segunda espera a primeira e usa o token novo. Duas travas: uma no processo (a segunda requisição nem vai ao banco)
// e uma ENTRE processos (advisory lock do Postgres): no deploy sem queda dois containers ficam de pé ao mesmo tempo.
import type { Idioma } from '@/i18n/idioma';
import { textosDoProxy } from '@/i18n/proxy';
import type { CredenciaisDoMotor, ExecutorDoMotor } from '@/upstream';
import { getExecutor, logParaOMotor } from '@/upstream';
import { logDaArea } from '@/lib/log';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { unicoNoProcesso } from '@/server/unico';

const log = logDaArea('credenciais');
const VALIDADE_MS = 30_000;

// Um por processo (ver `unico.ts`): a troca de credencial vem de uma ação do painel, a renovação vem do proxy e da
// tarefa de fundo, cada um numa cópia deste módulo. `renovando` é o que impede duas renovações da mesma conta.
const { cache, renovando } = unicoNoProcesso('credenciais-do-proxy', () => ({
  cache: new Map<string, { dados: Uint8Array; dataKeyId: number; ate: number }>(),
  renovando: new Map<string, Promise<Renovacao>>(),
}));

type MotivoDaCredencial = 'contaRemovida' | 'chaveMestra';

/** Leva código; o `message` fica em português, para o log. */
export class CredencialIlegivel extends Error {
  constructor(readonly codigo: MotivoDaCredencial) {
    super(textosDoProxy['pt-BR'].credencial[codigo]);
  }
}

/** Por que a credencial da conta não pôde ser usada, num idioma. Erro de outra origem passa como veio. */
export function motivoDaCredencial(erro: unknown, idioma: Idioma): string {
  if (erro instanceof CredencialIlegivel) return textosDoProxy[idioma].credencial[erro.codigo];
  return erro instanceof Error ? erro.message : String(erro);
}

export async function lerCredenciais(contaId: string, agora = Date.now()): Promise<CredenciaisDoMotor> {
  let guardada = cache.get(contaId);
  if (!guardada || guardada.ate <= agora) {
    const linha = await db().account.findUnique({ where: { id: contaId }, select: { credentials: true, dataKeyId: true } });
    if (!linha) throw new CredencialIlegivel('contaRemovida');
    guardada = { dados: linha.credentials, dataKeyId: linha.dataKeyId, ate: agora + VALIDADE_MS };
    cache.set(contaId, guardada);
  }
  return decifrar(contaId, guardada.dados, guardada.dataKeyId);
}

async function decifrar(contaId: string, dados: Uint8Array, dataKeyId: number): Promise<CredenciaisDoMotor> {
  try {
    return await cofre().decifrarCredencial<CredenciaisDoMotor>(contaId, dados, dataKeyId);
  } catch {
    // Chave-mestra trocada, dado corrompido ou credencial de outra conta: nunca tentar com ela.
    throw new CredencialIlegivel('chaveMestra');
  }
}

function expiraEm(c: Record<string, unknown>): Date | null {
  if (typeof c.expiresAt === 'string' || typeof c.expiresAt === 'number') {
    const d = new Date(c.expiresAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Junta o que o provedor devolveu na renovação com a credencial atual (mesma regra do 9router). */
export function mesclarRenovacao(atual: CredenciaisDoMotor, nova: Record<string, unknown>, agora = Date.now()): CredenciaisDoMotor {
  const { expiresIn, ...resto } = nova;
  delete resto.existingProviderSpecificData; // campo de trânsito do 9router, não é credencial
  const expiresAt =
    typeof expiresIn === 'number' && expiresIn > 0 ? new Date(agora + expiresIn * 1000).toISOString() : typeof resto.expiresAt === 'string' ? resto.expiresAt : atual.expiresAt;
  const psd = resto.providerSpecificData as Record<string, unknown> | undefined;
  return {
    ...atual,
    ...resto,
    ...(expiresAt ? { expiresAt } : {}),
    providerSpecificData: psd ? { ...atual.providerSpecificData, ...psd } : atual.providerSpecificData,
    lastRefreshAt: new Date(agora).toISOString(),
  };
}

export async function gravarCredenciais(contaId: string, credenciais: CredenciaisDoMotor): Promise<void> {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(contaId, credenciais);
  await db().account.update({ where: { id: contaId }, data: { credentials: Uint8Array.from(dados), dataKeyId, tokenExpiresAt: expiraEm(credenciais) } });
  cache.set(contaId, { dados, dataKeyId, ate: Date.now() + VALIDADE_MS });
}

/** O que aconteceu na conferência: token em dia (ou sem renovação), renovado agora, ou renovação que falhou. */
export type Renovacao = { credenciais: CredenciaisDoMotor; resultado: 'em-dia' | 'renovado' | 'falhou' };

/** Renova o token se estiver perto de expirar. Falha na renovação não impede a tentativa: o motor tenta de novo no 401. */
export async function garantirTokenValido(upstreamId: string, contaId: string, credenciais: CredenciaisDoMotor): Promise<CredenciaisDoMotor> {
  return (await renovarSePreciso(upstreamId, contaId, credenciais)).credenciais;
}

/** O mesmo, dizendo o desfecho (a renovação em segundo plano conta e adia quem falha). Divide a trava com o proxy. */
export async function renovarSePreciso(upstreamId: string, contaId: string, credenciais: CredenciaisDoMotor): Promise<Renovacao> {
  const executor = getExecutor(upstreamId);
  if (executor.noAuth || !credenciais.refreshToken || !executor.needsRefresh(credenciais)) return { credenciais, resultado: 'em-dia' };
  const emCurso = renovando.get(contaId);
  if (emCurso) return emCurso;
  const tarefa = (async (): Promise<Renovacao> => {
    try {
      return await renovarComTravaNoBanco(executor, upstreamId, contaId);
    } catch (erro) {
      log.warn({ contaId, upstreamId, erro: (erro as Error).message }, 'renovação antecipada do token falhou: segue com a atual');
      return { credenciais, resultado: 'falhou' };
    } finally {
      renovando.delete(contaId);
    }
  })();
  renovando.set(contaId, tarefa);
  return tarefa;
}

/**
 * A renovação com a trava ENTRE processos: advisory lock do Postgres pela conta, preso à transação (sai sozinho no fim,
 * mesmo se o processo cair). Quem chega depois espera, relê do banco DENTRO da trava e encontra o token já renovado.
 * A transação fica aberta durante a chamada ao provedor (segundos, e só quando o token está perto de vencer).
 */
export async function renovarComTravaNoBanco(executor: Pick<ExecutorDoMotor, 'needsRefresh' | 'refreshCredentials'>, upstreamId: string, contaId: string): Promise<Renovacao> {
  const r = await db().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`renovacao:${contaId}`}, 0))`;
      const linha = await tx.account.findUnique({ where: { id: contaId }, select: { credentials: true, dataKeyId: true } });
      if (!linha) throw new CredencialIlegivel('contaRemovida');
      const atual = await decifrar(contaId, linha.credentials, linha.dataKeyId);
      if (!executor.needsRefresh(atual)) return { credenciais: atual, resultado: 'em-dia' as const, gravada: null };
      const nova = await executor.refreshCredentials(atual, logParaOMotor);
      if (!nova || !(nova.accessToken || nova.apiKey || nova.copilotToken)) {
        log.warn({ contaId, upstreamId }, 'renovação antecipada do token não devolveu credencial: segue com a atual');
        return { credenciais: atual, resultado: 'falhou' as const, gravada: null };
      }
      const mesclada = mesclarRenovacao(atual, nova);
      const gravada = await cofre().cifrarCredencial(contaId, mesclada);
      await tx.account.update({ where: { id: contaId }, data: { credentials: Uint8Array.from(gravada.dados), dataKeyId: gravada.dataKeyId, tokenExpiresAt: expiraEm(mesclada) } });
      log.info({ contaId, upstreamId }, 'token renovado antes de expirar');
      return { credenciais: mesclada, resultado: 'renovado' as const, gravada };
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
  if (r.gravada) cache.set(contaId, { dados: r.gravada.dados, dataKeyId: r.gravada.dataKeyId, ate: Date.now() + VALIDADE_MS });
  else cache.delete(contaId);
  return { credenciais: r.credenciais, resultado: r.resultado };
}

/** O motor renovou sozinho (depois de um 401): grava a nova credencial. */
export async function aoRenovarNoMotor(contaId: string, atual: CredenciaisDoMotor, nova: Record<string, unknown>): Promise<void> {
  try {
    await gravarCredenciais(contaId, mesclarRenovacao(atual, nova));
    log.info({ contaId }, 'token renovado pelo motor depois de um 401');
  } catch (erro) {
    log.error({ contaId, erro: (erro as Error).message }, 'não foi possível gravar o token renovado');
  }
}

/** Quem grava credencial por fora (conectar conta, importar) chama isto. */
export function esquecerCredencial(contaId?: string): void {
  if (contaId) cache.delete(contaId);
  else cache.clear();
}
