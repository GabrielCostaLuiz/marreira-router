// Logger único do servidor (pino, JSON em uma linha). Nenhum `console.log` solto no código do app: tudo passa por aqui,
// para o log ser consultável (`docker logs` + filtro por `area`).
import pino from 'pino';

const NIVEIS = new Set(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']);

function nivel(): string {
  const valor = process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info');
  return NIVEIS.has(valor) ? valor : 'info';
}

export const logger = pino({
  level: nivel(),
  base: { app: 'marreira-router' },
  // Nunca deixar segredo vazar por descuido: estes caminhos saem mascarados de qualquer linha.
  redact: {
    paths: ['authorization', 'apiKey', 'accessToken', 'refreshToken', 'password', '*.authorization', '*.apiKey', '*.accessToken', '*.refreshToken', '*.password'],
    censor: '****',
  },
});

/** Logger filho de uma área (`proxy`, `motor`, `saude`, `cofre`…): toda linha leva `area`. */
export function logDaArea(area: string) {
  return logger.child({ area });
}
