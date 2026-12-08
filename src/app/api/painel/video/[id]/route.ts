// O arquivo do vídeo da aba de teste do Simulador: o `<video>` do navegador não manda `Authorization`, então este endereço é
// autenticado pela SESSÃO do painel (cookie), como as ações: quem opera contas (`contas.operar`) vê o vídeo pelo id do job,
// sem a chave de API. O conteúdo vem do provedor com a chave da conta e passa em fluxo (`baixarJob`).
import { executar } from '@/server/painel/acao';
import { db } from '@/server/db';
import { baixarJob } from '@/server/proxy/videos';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await contexto.params;
  const desfecho = await executar('contas.operar', async () => {
    const job = await db().videoJob.findUnique({ where: { id } });
    return job ? baixarJob(job, new URL(request.url).searchParams.get('index'), request.signal) : null;
  });
  if (!desfecho.ok) return Response.json(desfecho, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  return desfecho.dados ?? new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
