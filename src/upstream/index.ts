// Fachada do motor do 9router: o ÚNICO ponto por onde o código do Marreira Router importa `vendor/9router`.
//
// A ordem dos imports importa: a pasta de dados precisa estar definida antes de o motor carregar (ele lê
// `process.env.DATA_DIR` e, sem ela, escreveria em `~/.9router`, a pasta de um 9router instalado na máquina).
import './shims/dataDir';
// Carrega o motor como o 9router faz: registra os tradutores e instala o fetch com proxy/keep-alive do upstream.
import 'open-sse/index.js';
import { handleChatCore } from 'open-sse/handlers/chatCore.js';
import { detectFormatByEndpoint, FORMATS } from 'open-sse/translator/formats.js';
import { logDaArea } from '@/lib/log';

export type {
  ArgumentosDoChatCore,
  CredenciaisDoMotor,
  LogDoMotor,
  ResultadoDoChatCore,
} from 'open-sse/handlers/chatCore.js';
export { comTentativa, lerUso, tentativaAtual } from './contexto';
export type { ContextoDaTentativa, DetalheDaTentativa, UsoDeTokens } from './contexto';

export { handleChatCore, detectFormatByEndpoint, FORMATS };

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
