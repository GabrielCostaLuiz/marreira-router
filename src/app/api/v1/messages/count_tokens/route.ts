// POST /v1/messages/count_tokens: estimativa local (não chama provedor).
import { contarTokens } from '@/server/proxy/rotas-simples';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return contarTokens(request);
}
