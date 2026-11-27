// POST /v1/images/generations (formato OpenAI): geração de imagem pelo provedor que gera (openai/gpt-image-1, gemini/…).
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/images/generations');
}
