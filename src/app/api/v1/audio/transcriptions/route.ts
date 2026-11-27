// POST /v1/audio/transcriptions (formato OpenAI, multipart): áudio em texto (STT). ElevenLabs: el/scribe_v1.
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/audio/transcriptions');
}
