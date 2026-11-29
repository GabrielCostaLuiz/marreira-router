// Leitura de cota em segundo plano, a cada 10 min. Mesma regra da renovação: só conta que ESTE roteador usou nos últimos
// 7 dias (ler a cota pode renovar o token antes, e conta importada e parada continua sendo do 9router de onde veio).
// Conta nova aparece com cota no "Testar conta", sem esperar o primeiro uso.
// O motivo de uma leitura que falha só vai para o log, que é em português.
import { IDIOMA_PADRAO } from '@/i18n/idioma';
import { logDaArea } from '@/lib/log';
import { atualizarCotaDaConta } from '@/server/cotas';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { USADA_NOS_ULTIMOS_MS } from './renovacao';

const log = logDaArea('tarefas');

/** Provedor sem leitor de cota no motor: não tenta de novo neste processo (a resposta não muda sem sync do motor). */
const global = globalThis as typeof globalThis & { __mrSemLeitorDeCota?: Set<string> };
const semLeitor = (global.__mrSemLeitorDeCota ??= new Set());

export type ResultadoDaLeitura = { lidas: number; semLeitura: number; falharam: number };

export async function lerCotas(agora = Date.now()): Promise<ResultadoDaLeitura> {
  const contas = await db().account.findMany({
    where: { status: { notIn: ['paused', 'error'] }, lastUsedAt: { gte: new Date(agora - USADA_NOS_ULTIMOS_MS) } },
    select: { id: true, alias: true, provider: { select: { id: true, upstreamId: true } } },
  });
  const r: ResultadoDaLeitura = { lidas: 0, semLeitura: 0, falharam: 0 };
  for (const c of contas) {
    if (semLeitor.has(c.provider.upstreamId)) {
      r.semLeitura++;
      continue;
    }
    try {
      const cota = await atualizarCotaDaConta(c.id, c.provider.upstreamId, IDIOMA_PADRAO);
      if ('semLeitura' in cota) {
        if (/not implemented/i.test(cota.semLeitura)) semLeitor.add(c.provider.upstreamId);
        r.semLeitura++;
      } else r.lidas++;
    } catch (erro) {
      r.falharam++;
      log.warn({ conta: `${c.provider.id}@${c.alias}`, erro: (erro as Error).message }, 'leitura de cota falhou');
    }
  }
  // O motor de roteamento lê a cota da foto: a próxima requisição já escolhe com o dado novo.
  if (r.lidas) invalidarFoto();
  return r;
}

/** Para os testes. */
export function esquecerProvedoresSemLeitor(): void {
  semLeitor.clear();
}
