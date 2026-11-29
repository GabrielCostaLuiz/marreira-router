// Rotas do formato Gemini (`/v1beta/models/{modelo}:{método}`): o SDK do Google (@google/genai) e o Gemini CLI com
// `GOOGLE_GEMINI_BASE_URL` apontando para o roteador. O modelo vem no CAMINHO e pode ter barra (`cc/claude-opus-5-5`
// chega como `models/cc/claude-opus-5-5:generateContent`); a chave do Marreira Router vai em `x-goog-api-key` (chave na
// URL, `?key=`, não é aceita: ficaria no log de qualquer proxy no caminho).
import { textosDoProxy } from '@/i18n/proxy';
import { idiomaDaInstancia } from '@/server/foto';
import { autenticar } from './chave';
import { atender, ENDPOINT_GEMINI } from './executor';
import { lerObjetoJson, mensagemDeCorpoGrande } from './pedido-http';
import { respostaDeErro } from './respostas';
import { medirCorpo, tokensEstimados } from './tamanho';

const STREAM_DO_METODO: Record<string, boolean> = { generateContent: false, streamGenerateContent: true };

/** `['cc', 'claude-opus-5-5:generateContent']` → modelo e método. */
export function lerCaminhoGemini(caminho: string[]): { modelo: string; metodo: string } | null {
  const alvo = caminho.join('/');
  const i = alvo.lastIndexOf(':');
  if (i <= 0) return null;
  let modelo = alvo.slice(0, i);
  try {
    modelo = decodeURIComponent(modelo);
  } catch {
    // já veio decodificado (e com um % solto)
  }
  return { modelo, metodo: alvo.slice(i + 1) };
}

export async function atenderGemini(request: Request, caminho: string[]): Promise<Response> {
  const lido = lerCaminhoGemini(caminho);
  if (!lido) return respostaDeErro(ENDPOINT_GEMINI, 404, textosDoProxy[await idiomaDaInstancia()].gemini.caminho);
  if (lido.metodo === 'countTokens') return contarTokensGemini(request);
  const stream = STREAM_DO_METODO[lido.metodo];
  if (stream === undefined) return respostaDeErro(ENDPOINT_GEMINI, 404, textosDoProxy[await idiomaDaInstancia()].gemini.metodo(lido.metodo));
  return atender(request, ENDPOINT_GEMINI, undefined, { modelo: lido.modelo, stream });
}

/** `:countTokens`: estimativa local (a mesma do proxy, `tamanho.ts`), sem chamar provedor. Exige a chave. */
async function contarTokensGemini(request: Request): Promise<Response> {
  const auth = await autenticar(request.headers);
  if ('erro' in auth) return respostaDeErro(ENDPOINT_GEMINI, 401, textosDoProxy[await idiomaDaInstancia()].erros.semChaveValidaGemini);
  const corpo = await lerObjetoJson(request);
  if (corpo === 'grande') return respostaDeErro(ENDPOINT_GEMINI, 413, mensagemDeCorpoGrande(await idiomaDaInstancia(), 'json'), { codigo: 'corpo_grande' });
  if (!corpo) return respostaDeErro(ENDPOINT_GEMINI, 400, textosDoProxy[await idiomaDaInstancia()].erros.corpoInvalido);
  const pedido = (corpo as { generateContentRequest?: unknown }).generateContentRequest ?? corpo;
  return Response.json({ totalTokens: tokensEstimados(medirCorpo(pedido)) }, { headers: { 'Cache-Control': 'no-store' } });
}
