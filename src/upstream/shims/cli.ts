// Adaptadores das bibliotecas de TERMINAL que o código de login pela CLI do 9router importa (`open`, `ora`, `chalk`).
// O motor alcança esses arquivos (ex.: a renovação de token passa por `oauth/services/xai.js`), mas no Gabriel Router
// Router ninguém usa o fluxo de terminal: o login é pelo painel. Servidor não abre navegador nem desenha spinner.
import { logDaArea } from '@/lib/log';

const log = logDaArea('motor-9router');

/** `open`: o servidor nunca abre navegador. Quem chama recebe o erro e o link segue disponível no painel. */
export default async function abrirNavegador(alvo: string): Promise<never> {
  log.warn({ alvo }, 'o motor tentou abrir um navegador no servidor; o login é feito pelo painel');
  throw new Error('O Gabriel Router não abre navegador no servidor: conclua o login pelo painel.');
}
