// POST /v1beta/models/{modelo}:generateContent | :streamGenerateContent | :countTokens (formato Gemini): SDK do Google
// e Gemini CLI. O modelo vem no caminho; a chave do Marreira Router em `x-goog-api-key`.
import { atenderGemini } from '@/server/proxy/gemini';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: Promise<{ caminho: string[] }> }): Promise<Response> {
  return atenderGemini(request, (await params).caminho);
}
