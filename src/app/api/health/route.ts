// GET /api/health: público e sem cache. É o que o monitor de uptime e o `scripts/deploy.sh` consultam.
import { logDaArea } from '@/lib/log';
import { verificarSaude } from '@/server/saude';

export const dynamic = 'force-dynamic';

const log = logDaArea('saude');

export async function GET(): Promise<Response> {
  const { http, corpo } = await verificarSaude();
  // Só o que falha vai ao log: o monitor bate a cada minuto e o "tudo certo" não precisa de linha.
  if (http !== 200) log.warn({ db: corpo.db }, 'health check não está ok');
  return Response.json(corpo, { status: http, headers: { 'Cache-Control': 'no-store' } });
}
