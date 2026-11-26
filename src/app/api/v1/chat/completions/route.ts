// POST /v1/chat/completions (formato OpenAI): Cursor, Cline, Continue, SDKs OpenAI e o resto.
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/chat/completions');
}
