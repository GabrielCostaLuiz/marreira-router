// POST /v1/videos/generations: cria um vídeo no provedor (job assíncrono). O modelo leva o provedor na frente
// (`openrouter/google/veo-3.1`); a resposta traz o id do roteador e o endereço para consultar (`GET /v1/videos/{id}`).
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/videos/generations');
}
