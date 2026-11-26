// /api/auth/*: login, sessão, verificação em duas etapas e chave de acesso (better-auth). O IP que o better-auth usa
// para o limite de tentativas é o NOSSO (`ipDoCliente`), num cabeçalho que o cliente não consegue escrever: o dele é
// descartado. Exposto direto, sem proxy confiável, todo mundo cai no mesmo balde ("desconhecido"), o que não deixa
// contornar o limite forjando X-Forwarded-For; a trava por conta e a chave de acesso seguem valendo.
import { auth, CABECALHO_DO_IP } from '@/server/auth';
import { ipDoCliente, saltosDeProxy } from '@/server/proxy/pedido-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function comIpConfiavel(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.set(CABECALHO_DO_IP, ipDoCliente(request.headers, saltosDeProxy()) ?? 'desconhecido');
  return new Request(request, { headers, duplex: 'half' } as RequestInit);
}

export function GET(request: Request): Promise<Response> {
  return auth().handler(comIpConfiavel(request));
}

export function POST(request: Request): Promise<Response> {
  return auth().handler(comIpConfiavel(request));
}
