// Rotas do painel que recebem arquivo (o envio passa de 1 MB, o teto das server actions): só atendem o próprio painel.
// Cabeçalho `x-mr-painel` (outro site não manda cabeçalho próprio sem passar pelo CORS) e `Origin`, quando vem, igual
// ao host. Sessão e permissão continuam com o `executar`, como nas ações.

import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';

/** A resposta de recusa no mesmo formato do `Desfecho` das ações. */
export function recusado(status: number, titulo: string, mensagem: string): Response {
  return Response.json({ ok: false, titulo, mensagem }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** `null` = o pedido veio do próprio painel; senão, a recusa pronta. */
export async function recusaDeOrigem(request: Request): Promise<Response | null> {
  const recusar = async (motivo: 'soOPainel' | 'outraOrigem') => {
    const t = textosDoPainel[await idiomaDoPedido()].envio;
    return recusado(403, t.recusado, t[motivo]);
  };
  if (request.headers.get('x-mr-painel') !== '1') return recusar('soOPainel');
  const origem = request.headers.get('origin');
  // `Origin: null` (iframe isolado, redirecionamento vindo de outro site) não é um endereço: recusa, em vez de o
  // `new URL` lançar e a rota responder 500.
  if (origem && (!URL.canParse(origem) || new URL(origem).host !== request.headers.get('host'))) return recusar('outraOrigem');
  return null;
}
