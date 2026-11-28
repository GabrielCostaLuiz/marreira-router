// Qualquer método em /v1/elevenlabs/<caminho da API>: a passagem nativa do ElevenLabs (SDK oficial apontado para o
// roteador, chave do roteador em xi-api-key). O caminho, o nível da chave e a chamada ficam em src/server/proxy.
import { atenderElevenLabs } from '@/server/proxy/elevenlabs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Contexto = { params: Promise<{ caminho: string[] }> };

async function repassar(request: Request, { params }: Contexto): Promise<Response> {
  return atenderElevenLabs(request, (await params).caminho);
}

export const GET = repassar;
export const POST = repassar;
export const PUT = repassar;
export const PATCH = repassar;
export const DELETE = repassar;
