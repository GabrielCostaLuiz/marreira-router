// POST /v1/audio/speech (formato OpenAI): texto em áudio (TTS). ElevenLabs: el/eleven_v4 com `voice` = id da voz.
import { atender } from '@/server/proxy/executor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function POST(request: Request): Promise<Response> {
  return atender(request, '/v1/audio/speech');
}
