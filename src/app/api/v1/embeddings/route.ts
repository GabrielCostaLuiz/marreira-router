// POST /v1/embeddings (formato OpenAI): vetores de texto. Modelo com prefixo do provedor que faz embeddings (openai/text-embedding-3-small).
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/embeddings');
}
