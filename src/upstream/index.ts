// Fachada do motor do 9router: o ÚNICO ponto por onde o código do Marreira Router importa `vendor/9router`.
//
// A ordem dos imports importa: a pasta de dados precisa estar definida antes de o motor carregar (ele lê
// `process.env.DATA_DIR` e, sem ela, escreveria em `~/.9router`, a pasta de um 9router instalado na máquina).
import './shims/dataDir';
// Carrega o motor como o 9router faz: registra os tradutores e instala o fetch com proxy/keep-alive do upstream.
import 'open-sse/index.js';
import { getExecutor } from 'open-sse/executors/index.js';
import { handleChatCore } from 'open-sse/handlers/chatCore.js';
import { detectFormatByEndpoint, FORMATS } from 'open-sse/translator/formats.js';
import { resolveSessionIdentity } from 'open-sse/utils/sessionManager.js';
import { logDaArea } from '@/lib/log';

export type {
  ArgumentosDoChatCore,
  CredenciaisDoMotor,
  LogDoMotor,
  ResultadoDoChatCore,
} from 'open-sse/handlers/chatCore.js';
export { comTentativa, lerUso, tentativaAtual } from './contexto';
export { comoChegaOSchema, pedeJsonSchema, type ChegadaDoSchema } from './saida-estruturada';
export { anexosPorFormato, comoChegaOAnexo, repasseNativo, FORMATOS_DE_API, type FormatoDeApi } from './anexos';
export { lerCotaNoProvedor, normalizarJanelas, rotuloDaJanela, type CotaLida, type JanelaLida } from './cotas';
export { resgatarResetDoCodex, UPSTREAM_CLAUDE, UPSTREAM_CODEX, type Resgate, type ResultadoDoResgate } from './resets';
export { desembrulharSseGemini, juntarPedacosGemini, juntarSseGemini, pedidoGeminiParaOMotor, type PedacoGemini } from './gemini';
export { listarModelosAoVivo, lerListaDeModelos, urlDaListaDeModelos, type ListaAoVivo, type ModeloAoVivo } from './modelos-ao-vivo';
export { destinoLiberado, esquecerDestinos, motivoDoDestino, problemaNaFormaDoDestino, problemaNoDestino } from './destino';
export {
  apagarVozElevenLabs,
  chamarElevenLabs,
  clonarVozElevenLabs,
  desenharVozElevenLabs,
  lerAssinaturaElevenLabs,
  listarVozesElevenLabs,
  motivoDoElevenLabs,
  salvarVozDesenhadaElevenLabs,
  UPSTREAM_ELEVENLABS,
  type ChamadaNativa,
  type PreviaDeVoz,
  type RespostaDoElevenLabs,
  type ResultadoNativo,
  type VozDaConta,
} from './elevenlabs';
export { chamarMidia, serveOServico, SERVICO_DO_ENDPOINT, SERVICOS_SEM_MODELO, servicosDoProvedor, testarSemCusto, type ChamadaDeMidia, type EndpointDeMidia, type ResultadoDeMidia, type TesteSemCusto, type Voz, type ServicoDeMidia } from './midia';
export {
  consultarDispositivo,
  fluxoDoLogin,
  pedirCodigoDeDispositivo,
  prepararLoginNoNavegador,
  retornoDoLogin,
  trocarCodigoPorToken,
  type FluxoDoLogin,
  type InicioDoDispositivo,
  type InicioNoNavegador,
  type ResultadoDaConsulta,
  type TokensDoLogin,
} from './oauth';
export type { ContextoDaTentativa, DetalheDaTentativa, UsoDeTokens } from './contexto';

export { handleChatCore, detectFormatByEndpoint, FORMATS, getExecutor };
export type { ExecutorDoMotor } from 'open-sse/executors/index.js';

const SEM_SESSAO = 'marreira-router:sem-sessao';
const reservaDaSessao = resolveSessionIdentity({ headers: {}, body: {}, connectionId: SEM_SESSAO }).sessionId;

/**
 * Identidade da sessão do cliente (cache de prompt): o cabeçalho de sessão do Claude Code, o `prompt_cache_key` do
 * Codex, `session_id`, ou a derivada da primeira resposta do assistente. Null quando não há nenhuma: o valor de
 * reserva do motor é o mesmo para todo mundo e grudaria todas as sessões numa conta só.
 */
export function sessaoDoCliente(headers: Record<string, string>, body: unknown): string | null {
  const { sessionId } = resolveSessionIdentity({ headers, body, connectionId: SEM_SESSAO });
  return sessionId && sessionId !== reservaDaSessao ? sessionId : null;
}

const logMotor = logDaArea('motor-9router');

/** Logger para o motor: as linhas dele vão para o nosso log (JSON), em `debug` para não poluir o `info`. */
export const logParaOMotor = {
  debug: (tag: string, msg: string) => logMotor.debug({ tag }, msg),
  info: (tag: string, msg: string) => logMotor.debug({ tag }, msg),
  warn: (tag: string, msg: string) => logMotor.warn({ tag }, msg),
  error: (tag: string, msg: string) => logMotor.error({ tag }, msg),
  line: (_reqTag: string, _icone: string, msg: string) => logMotor.debug(msg),
  errorLine: (_reqTag: string, _icone: string, msg: string) => logMotor.warn(msg),
};
