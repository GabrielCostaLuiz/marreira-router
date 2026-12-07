// GET /v1/videos/{id}: o andamento do vídeo; pronto, traz os endereços do arquivo (`/v1/videos/{id}/content`). Só a chave que
// criou o vídeo o enxerga.
import { consultarVideo } from '@/server/proxy/videos';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  return consultarVideo(request, (await contexto.params).id);
}
