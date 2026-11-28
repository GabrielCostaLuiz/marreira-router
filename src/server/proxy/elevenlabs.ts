// Passagem nativa do ElevenLabs: `/v1/elevenlabs/<caminho da API>` repassa qualquer chamada da API oficial com a conta
// do roteador, pelo mesmo executor das rotas compatíveis (chave, plano, troca de conta, registro). O SDK oficial aponta
// para `<roteador>/v1/elevenlabs` e manda a chave do roteador em `xi-api-key`. Aqui: o caminho conferido, o que é
// geração (troca de conta) e o nível da chave (`seguranca.elevenlabs`).
import type { Chave } from '@/engine/tipos';
import { atender, type EndpointDoProxy } from './executor';
import { respostaDeErro } from './respostas';

export const ENDPOINT_ELEVENLABS = '/v1/elevenlabs' satisfies EndpointDoProxy;

/** O corpo cru fica na memória (para repetir em outra conta): teto de 100 MB. */
export const LIMITE_DO_CORPO_ELEVENLABS = 100 * 1024 * 1024;

/**
 * Endpoints de GERAÇÃO, sem estado na conta (caminho depois da versão): podem ir a outra conta se uma falhar, e são o
 * que o nível "Só gerar" libera em POST. O resto (vozes, dublagem, agentes, projetos) cria ou muda algo numa conta só.
 */
const GERACAO = [
  /^text-to-speech\/[^/]+(\/stream)?(\/with-timestamps)?$/,
  /^text-to-speech\/[^/]+\/with-timestamps(\/stream)?$/,
  /^speech-to-text$/,
  /^sound-generation$/,
  /^music(\/(stream|detailed|plan))?$/,
  /^speech-to-speech\/[^/]+(\/stream)?$/,
  /^voice-changer\/[^/]+(\/stream)?$/,
  /^audio-isolation(\/stream)?$/,
  /^text-to-dialogue(\/stream)?(\/with-timestamps)?$/,
  /^forced-alignment$/,
  /^text-to-voice\/(design|create-previews)$/,
  /^text-to-voice\/[^/]+\/remix$/,
];

export type CaminhoElevenLabs = { caminho: string; recurso: string; geracao: boolean; emStream: boolean };

/**
 * Monta o caminho no ElevenLabs a partir dos segmentos (o Next já os decodificou). Recusa segmento vazio, `.`, `..` e
 * qualquer um que leve barra ou parte de URL: o pedido nunca sai da API do ElevenLabs. O 1º segmento é a versão.
 */
export function lerCaminhoElevenLabs(segmentos: string[]): CaminhoElevenLabs | { erro: string } {
  if (segmentos.length < 2) return { erro: 'Falta o caminho da API do ElevenLabs depois de /v1/elevenlabs (exemplo: /v1/elevenlabs/v1/voices).' };
  if (segmentos.some((s) => !s || s === '.' || s === '..' || /[/\\?#\s]/.test(s))) return { erro: 'Caminho inválido para a API do ElevenLabs.' };
  if (!/^v\d+$/.test(segmentos[0]!)) return { erro: 'O caminho começa pela versão da API do ElevenLabs (v1 ou v2), como no SDK oficial.' };
  const depoisDaVersao = segmentos.slice(1).join('/');
  return {
    caminho: `/${segmentos.map(encodeURIComponent).join('/')}`,
    recurso: segmentos[1]!,
    geracao: GERACAO.some((r) => r.test(depoisDaVersao)),
    emStream: segmentos.at(-1) === 'stream',
  };
}

/** O nível da chave alcança o pedido? `gerar` = leitura (GET) e POST de geração; `tudo` = qualquer chamada. */
export function recusaDoNivel(chave: Chave, metodo: string, geracao: boolean): { codigo: string; mensagem: string } | null {
  const nivel = chave.seguranca.elevenlabs;
  if (nivel === 'tudo') return null;
  if (nivel === 'desligado') {
    return { codigo: 'elevenlabs_desligado', mensagem: `A chave "${chave.nome}" não tem a API nativa do ElevenLabs ligada. Ligue em Chaves de API → Segurança ("Só gerar" ou "Tudo").` };
  }
  if (metodo === 'GET' || (metodo === 'POST' && geracao)) return null;
  return {
    codigo: 'elevenlabs_so_geracao',
    mensagem: `A chave "${chave.nome}" só gera e lê no ElevenLabs. Criar, mudar ou apagar (vozes, dublagem, agentes) pede o nível "Tudo", em Chaves de API → Segurança.`,
  };
}

export async function atenderElevenLabs(request: Request, segmentos: string[]): Promise<Response> {
  const lido = lerCaminhoElevenLabs(segmentos);
  if ('erro' in lido) return respostaDeErro(ENDPOINT_ELEVENLABS, 400, lido.erro, { codigo: 'caminho_invalido' });
  const metodo = request.method.toUpperCase();
  return atender(request, ENDPOINT_ELEVENLABS, undefined, undefined, {
    upstreamId: 'elevenlabs',
    nomeDoServico: 'a API nativa do ElevenLabs',
    metodo,
    caminho: lido.caminho,
    consulta: new URL(request.url).search,
    // GET fica com o nome do recurso; o resto leva o método: uma permissão de escrita que falta não trava a leitura.
    recurso: metodo === 'GET' ? lido.recurso : `${lido.recurso}.${metodo.toLowerCase()}`,
    trocaDeConta: metodo === 'POST' && lido.geracao,
    emStream: lido.emStream,
    limiteDoCorpo: {
      bytes: LIMITE_DO_CORPO_ELEVENLABS,
      mensagem: 'O corpo passa de 100 MB, o teto da passagem nativa. Para dublar arquivo grande, mande o endereço dele em source_url.',
    },
    recusaDaChave: (chave) => recusaDoNivel(chave, metodo, lido.geracao),
  });
}
