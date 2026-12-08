// GET /v1/videos/{id}/content?index=0: o arquivo do vídeo pronto, baixado do provedor com a chave da conta e repassado. A chave
// da conta nunca chega ao cliente.
import { baixarVideo } from '@/server/proxy/videos';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  return baixarVideo(request, (await contexto.params).id, new URL(request.url).searchParams.get('index'));
}
