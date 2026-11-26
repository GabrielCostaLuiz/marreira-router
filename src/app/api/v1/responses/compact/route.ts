// POST /v1/responses/compact: compactação de contexto do Codex (o motor do 9router manda para o endpoint de compact).
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/responses/compact');
}
