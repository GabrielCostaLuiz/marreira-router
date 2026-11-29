// As duas rotas do `/v1` que não chamam provedor: a lista de modelos e a contagem de tokens. Também exigem a chave.
import { textosDoProxy } from '@/i18n/proxy';
import { estadoVivo } from '@/server/estado';
import { idiomaDaInstancia, obterFoto } from '@/server/foto';
import { autenticar, gastoDaChave } from './chave';
import { estimarTokensAnthropic } from './contar-tokens';
import { modelosDaChave, respostaDeModelos } from './modelos';
import { ipDoCliente, lerObjetoJson, mensagemDeCorpoGrande, saltosDeProxy } from './pedido-http';
import { respostaDeErro } from './respostas';

const SEM_CACHE = { 'Cache-Control': 'no-store' };

const semChave = async (endpoint: string) => respostaDeErro(endpoint, 401, textosDoProxy[await idiomaDaInstancia()].erros.semChaveValida, { codigo: 'chave_invalida' });

export async function listarModelos(request: Request): Promise<Response> {
  const formato = request.headers.has('anthropic-version') ? 'anthropic' : 'openai';
  const endpoint = formato === 'anthropic' ? '/v1/messages' : '/v1/models';
  const auth = await autenticar(request.headers);
  if ('erro' in auth) return semChave(endpoint);
  const servidor = await obterFoto();
  const agora = Date.now();
  const foto = estadoVivo().sobrepor(servidor.foto, agora);
  const gasto = await gastoDaChave(auth.chave.id, foto.padroes.fuso, agora);
  const modelos = modelosDaChave(foto, auth.chave, { ip: ipDoCliente(request.headers, saltosDeProxy()), gasto, agora });
  return Response.json(respostaDeModelos(modelos, formato, new Date(servidor.tiradaEm)), { headers: SEM_CACHE });
}

export async function contarTokens(request: Request): Promise<Response> {
  const endpoint = '/v1/messages/count_tokens';
  const auth = await autenticar(request.headers);
  if ('erro' in auth) return semChave(endpoint);
  const corpo = await lerObjetoJson(request);
  if (corpo === 'grande') return respostaDeErro(endpoint, 413, mensagemDeCorpoGrande(await idiomaDaInstancia(), 'json'), { codigo: 'corpo_grande' });
  if (!corpo) return respostaDeErro(endpoint, 400, textosDoProxy[await idiomaDaInstancia()].erros.corpoInvalido);
  return Response.json({ input_tokens: estimarTokensAnthropic(corpo) }, { headers: SEM_CACHE });
}
