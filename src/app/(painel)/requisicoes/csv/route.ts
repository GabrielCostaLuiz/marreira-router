// CSV das requisições com os mesmos filtros da tela. Mesma permissão da tela (`requisicoes.ver`): sem ela, 404 (como
// as páginas), para não confirmar que a rota existe.
import { textosDasRequisicoes } from '@/i18n/requisicoes';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { pode } from '@/server/auth/papeis';
import { sessaoAtual } from '@/server/auth/sessao';
import { filtrosDaUrl, requisicoesEmCsv } from '@/server/painel/requisicoes';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const usuario = await sessaoAtual();
  if (!usuario || !pode(usuario.papel, 'requisicoes.ver')) return new Response((await textosDe(textosDasRequisicoes)).csv.naoEncontrado, { status: 404 });
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const csv = await requisicoesEmCsv(filtrosDaUrl(params), await idiomaDoPedido());
  const dia = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${csv}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="requisicoes-${dia}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
