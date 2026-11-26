// GET /v1/models: só o que a chave pode chamar e que tem conta servindo agora.
import { listarModelos } from '@/server/proxy/rotas-simples';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET(request: Request): Promise<Response> {
  return listarModelos(request);
}
