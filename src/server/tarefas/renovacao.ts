// Renovação de token em segundo plano. A conta em uso não chega vencida à próxima requisição (a renovação sai do
// caminho quente) e o refresh token não envelhece parado: o Codex, por exemplo, pede renovação a cada 8 dias mesmo com
// o token de acesso válido. Quem decide se precisa é o executor de cada provedor (antecedência própria: Claude 4 h,
// Codex 10 min, o resto 5 min); a renovação divide a trava por conta com o proxy, então as duas nunca giram o mesmo
// refresh token ao mesmo tempo.
//
// Só entra conta que ESTE roteador usou nos últimos 7 dias. Conta importada que nunca atendeu aqui continua sendo do
// 9router de onde veio: renovar daqui giraria o refresh token e deslogaria o outro lado. Conta parada há mais tempo
// renova na próxima requisição, como antes.
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';
import { CredencialIlegivel, lerCredenciais, renovarSePreciso } from '@/server/proxy/credenciais';

const log = logDaArea('tarefas');
const MINUTO = 60_000;
export const USADA_NOS_ULTIMOS_MS = 7 * 24 * 60 * MINUTO;
/** Depois de uma falha, a conta espera 15 min, 30, 60 e então 2 h entre tentativas: refresh token recusado não vira
 *  uma chamada ao provedor a cada rodada. Volta ao normal na primeira renovação que der certo. */
const esperaDepoisDe = (falhas: number) => Math.min(15 * MINUTO * 2 ** (falhas - 1), 120 * MINUTO);

type Adiada = { falhas: number; ate: number };
const global = globalThis as typeof globalThis & { __mrRenovacaoAdiada?: Map<string, Adiada> };
const adiadas = (global.__mrRenovacaoAdiada ??= new Map());

export type ResultadoDaRenovacao = { conferidas: number; renovadas: number; falharam: number; adiadas: number };

export async function renovarTokens(agora = Date.now()): Promise<ResultadoDaRenovacao> {
  const contas = await db().account.findMany({
    where: { status: { not: 'paused' }, tokenExpiresAt: { not: null }, lastUsedAt: { gte: new Date(agora - USADA_NOS_ULTIMOS_MS) } },
    select: { id: true, provider: { select: { upstreamId: true } } },
    orderBy: { tokenExpiresAt: 'asc' },
  });
  const r: ResultadoDaRenovacao = { conferidas: 0, renovadas: 0, falharam: 0, adiadas: 0 };
  // Uma de cada vez: várias contas do mesmo provedor não disparam juntas no endpoint de token dele.
  for (const c of contas) {
    const adiada = adiadas.get(c.id);
    if (adiada && adiada.ate > agora) {
      r.adiadas++;
      continue;
    }
    r.conferidas++;
    let resultado: 'em-dia' | 'renovado' | 'falhou';
    try {
      resultado = (await renovarSePreciso(c.provider.upstreamId, c.id, await lerCredenciais(c.id))).resultado;
    } catch (erro) {
      // Credencial que não abre: nada a renovar até alguém trocá-la no painel (o proxy já tira a conta da rota).
      if (!(erro instanceof CredencialIlegivel)) throw erro;
      resultado = 'falhou';
    }
    if (resultado === 'falhou') {
      const falhas = (adiada?.falhas ?? 0) + 1;
      adiadas.set(c.id, { falhas, ate: agora + esperaDepoisDe(falhas) });
      r.falharam++;
    } else {
      adiadas.delete(c.id);
      if (resultado === 'renovado') r.renovadas++;
    }
  }
  if (r.renovadas || r.falharam) log.info({ tarefa: 'renovacao-de-tokens', ...r }, 'renovação de tokens em segundo plano');
  return r;
}

/** Para os testes: esquece as esperas de quem falhou. */
export function esquecerEsperas(): void {
  adiadas.clear();
}
