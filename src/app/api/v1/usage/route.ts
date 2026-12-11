// GET /v1/usage: quanto a chave que pergunta consumiu.
import { usoDaChave } from '@/server/proxy/uso-da-chave';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET(request: Request): Promise<Response> {
  return usoDaChave(request);
}
