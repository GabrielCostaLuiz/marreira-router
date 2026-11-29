// CSV do registro de auditoria com os mesmos filtros da aba. Mesma permissão da tela (`configuracoes.editar`): sem
// ela, 404 (como as páginas), para não confirmar que a rota existe.
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { pode } from '@/server/auth/papeis';
import { sessaoAtual } from '@/server/auth/sessao';
import { auditoriaEmCsv, filtrosDaAuditoria } from '@/server/painel/auditoria';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const usuario = await sessaoAtual();
  if (!usuario || !pode(usuario.papel, 'configuracoes.editar')) return new Response((await textosDe(textosDasConfiguracoes)).csv.naoEncontrado, { status: 404 });
  const csv = await auditoriaEmCsv(filtrosDaAuditoria(Object.fromEntries(new URL(request.url).searchParams)), await idiomaDoPedido());
  const dia = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${csv}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="auditoria-${dia}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
