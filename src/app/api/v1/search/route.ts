// POST /v1/search: busca na web pelo provedor que busca (glm/search, perplexity, gemini…). Sem `model`, vale o primeiro da
// rota que faça busca; o prefixo (`glm/search`) e o seletor (`@conta`) escolhem, como em qualquer outro serviço.
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/search');
}
