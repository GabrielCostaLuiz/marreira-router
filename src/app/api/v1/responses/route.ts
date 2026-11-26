// POST /v1/responses (Responses API da OpenAI): Codex.
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/responses');
}
