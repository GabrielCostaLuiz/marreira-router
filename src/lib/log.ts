// Logger único do servidor (pino, JSON em uma linha). Nenhum `console.log` solto no código do app: tudo passa por aqui,
// para o log ser consultável (`docker logs` + filtro por `area`).
import pino from 'pino';

const NIVEIS = new Set(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']);

function nivel(): string {
  const valor = process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info');
  return NIVEIS.has(valor) ? valor : 'info';
}

/**
 * Campos que saem mascarados de qualquer linha, se alguém os puser no log por descuido. Nomes de cabeçalho como chegam
 * num objeto de cabeçalhos (minúsculos) e como costumam ser escritos à mão; credencial nos dois estilos de nome.
 */
const SEGREDOS = [
  ...['authorization', 'Authorization', 'cookie', 'Cookie', 'set-cookie', 'x-api-key', 'x-goog-api-key', 'xi-api-key', 'proxy-authorization'],
  ...['apiKey', 'api_key', 'accessToken', 'access_token', 'refreshToken', 'refresh_token', 'idToken', 'id_token', 'token'],
  ...['password', 'senha', 'secret', 'clientSecret', 'client_secret', 'segredo', 'credencial'],
];
const ehIdentificador = (nome: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(nome);
/** Na raiz, um nível abaixo (`headers.cookie`) e dois (`req.headers.cookie`): o coringa do pino vale por nível. */
export const CAMINHOS_MASCARADOS = SEGREDOS.flatMap((nome) => (ehIdentificador(nome) ? [nome, `*.${nome}`, `*.*.${nome}`] : [`["${nome}"]`, `*["${nome}"]`, `*.*["${nome}"]`]));

export const logger = pino({
  level: nivel(),
  base: { app: 'marreira-router' },
  // Nunca deixar segredo vazar por descuido.
  redact: { paths: CAMINHOS_MASCARADOS, censor: '****' },
});

/** Logger filho de uma área (`proxy`, `motor`, `saude`, `cofre`…): toda linha leva `area`. */
export function logDaArea(area: string) {
  return logger.child({ area });
}
