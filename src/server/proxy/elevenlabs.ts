// Passagem nativa do ElevenLabs: `/v1/elevenlabs/<caminho da API>` repassa qualquer chamada da API oficial com a conta
// do roteador, pelo mesmo executor das rotas compatíveis (chave, plano, troca de conta, registro). O SDK oficial aponta
// para `<roteador>/v1/elevenlabs` e manda a chave do roteador em `xi-api-key`. Aqui: o caminho conferido, o que é
// geração (troca de conta) e o nível da chave (`seguranca.elevenlabs`).
import { textosDoProxy } from '@/i18n/proxy';
import type { TextosDoProxy } from '@/i18n/pt/proxy';
import { idiomaDaInstancia } from '@/server/foto';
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
export function lerCaminhoElevenLabs(segmentos: string[]): CaminhoElevenLabs | { erro: keyof TextosDoProxy['elevenlabs']['caminho'] } {
  if (segmentos.length < 2) return { erro: 'falta' };
  if (segmentos.some((s) => !s || s === '.' || s === '..' || /[/\\?#\s]/.test(s))) return { erro: 'invalido' };
  if (!/^v\d+$/.test(segmentos[0]!)) return { erro: 'versao' };
  const depoisDaVersao = segmentos.slice(1).join('/');
  return {
    caminho: `/${segmentos.map(encodeURIComponent).join('/')}`,
    recurso: segmentos[1]!,
    geracao: GERACAO.some((r) => r.test(depoisDaVersao)),
    emStream: segmentos.at(-1) === 'stream',
  };
}

/** O nível da chave alcança o pedido? `gerar` = leitura (GET) e POST de geração; `tudo` = qualquer chamada. */
export function recusaDoNivel(chave: Chave, metodo: string, geracao: boolean, t: TextosDoProxy['elevenlabs']): { codigo: string; mensagem: string } | null {
  const nivel = chave.seguranca.elevenlabs;
  if (nivel === 'tudo') return null;
  if (nivel === 'desligado') {
    return { codigo: 'elevenlabs_desligado', mensagem: t.desligado(chave.nome) };
  }
  if (metodo === 'GET' || (metodo === 'POST' && geracao)) return null;
  return { codigo: 'elevenlabs_so_geracao', mensagem: t.soGeracao(chave.nome) };
}

export async function atenderElevenLabs(request: Request, segmentos: string[]): Promise<Response> {
  const t = textosDoProxy[await idiomaDaInstancia()].elevenlabs;
  const lido = lerCaminhoElevenLabs(segmentos);
  if ('erro' in lido) return respostaDeErro(ENDPOINT_ELEVENLABS, 400, t.caminho[lido.erro], { codigo: 'caminho_invalido' });
  const metodo = request.method.toUpperCase();
  return atender(request, ENDPOINT_ELEVENLABS, undefined, undefined, {
    upstreamId: 'elevenlabs',
    nomeDoServico: t.nomeDoServico,
    metodo,
    caminho: lido.caminho,
    consulta: new URL(request.url).search,
    // GET fica com o nome do recurso; o resto leva o método: uma permissão de escrita que falta não trava a leitura.
    recurso: metodo === 'GET' ? lido.recurso : `${lido.recurso}.${metodo.toLowerCase()}`,
    trocaDeConta: metodo === 'POST' && lido.geracao,
    emStream: lido.emStream,
    limiteDoCorpo: {
      bytes: LIMITE_DO_CORPO_ELEVENLABS,
      mensagem: t.corpoGrande,
    },
    recusaDaChave: (chave) => recusaDoNivel(chave, metodo, lido.geracao, t),
  });
}
