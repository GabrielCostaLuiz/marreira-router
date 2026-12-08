// Faxina do registro de requisições: apaga o que passou da retenção (`security.retentionDays`). As tentativas saem
// junto (cascata no banco); o uso diário (`UsageDaily`, base dos orçamentos) e a auditoria ficam. Apaga em lotes, para
// não segurar o banco numa tabela grande.
import { esquemaConfiguracao } from '@/engine/esquemas';
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';

const log = logDaArea('faxina');
const LOTE = 5_000;

export async function faxinaDoRegistro(agora = Date.now()): Promise<{ apagadas: number; limite: Date }> {
  const linha = await db().settings.findUnique({ where: { id: 1 } });
  const dias = esquemaConfiguracao.parse(linha?.data ?? {}).security.retentionDays;
  const limite = new Date(agora - dias * 86_400_000);
  let apagadas = 0;
  for (;;) {
    const n = await db().$executeRaw`DELETE FROM "RequestLog" WHERE id IN (SELECT id FROM "RequestLog" WHERE at < ${limite} LIMIT ${LOTE})`;
    apagadas += n;
    if (n < LOTE) break;
  }
  if (apagadas) log.info({ apagadas, dias }, 'registro antigo apagado pela retenção');
  await faxinaDosVideos(agora);
  return { apagadas, limite };
}

/** Vídeo em andamento guardado há mais de 30 dias: o provedor já apagou o arquivo, e o cliente já o baixou ou desistiu. */
const DIAS_DO_VIDEO = 30;
export async function faxinaDosVideos(agora = Date.now()): Promise<number> {
  const { count } = await db().videoJob.deleteMany({ where: { createdAt: { lt: new Date(agora - DIAS_DO_VIDEO * 86_400_000) } } });
  if (count) log.info({ apagados: count, dias: DIAS_DO_VIDEO }, 'vídeos antigos apagados');
  return count;
}
