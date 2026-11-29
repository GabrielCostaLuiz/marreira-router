// Trava da conta por senhas erradas seguidas: `security.lockoutAfter` erros (padrão 5) travam a conta por 15 minutos.
// É POR CONTA, não por IP: forjar `X-Forwarded-For` não ajuda a adivinhar senha. A chave de acesso (passkey) continua
// entrando, para que alguém errando de propósito não tranque o dono do lado de fora.
import { APIError } from 'better-auth/api';
import { esquemaConfiguracao } from '@/engine/esquemas';
import { textosDoLogin } from '@/i18n/login';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import { logDaArea } from '@/lib/log';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';

const log = logDaArea('login');
export const MINUTOS_DE_TRAVA = 15;

async function configuracao() {
  const linha = await db().settings.findUnique({ where: { id: 1 } });
  return esquemaConfiguracao.parse(linha?.data ?? {});
}

const normalizar = (email: string) => email.trim().toLowerCase();

export async function conferirTravaAntesDoLogin(email: string, agora = new Date()): Promise<void> {
  const usuario = await db().user.findUnique({ where: { email: normalizar(email) }, select: { lockedUntil: true } });
  if (usuario?.lockedUntil && usuario.lockedUntil > agora) {
    const { prefs } = await configuracao();
    // No idioma de quem está tentando entrar, com a hora no fuso da instância.
    const [t, formato] = await Promise.all([textosDe(textosDoLogin), formatoDoPedido()]);
    throw new APIError('FORBIDDEN', { code: 'CONTA_TRAVADA', message: t.contaTravadaAte(formato.noFuso(prefs.tz).hm(usuario.lockedUntil)) });
  }
}

/** Depois do `/sign-in/email`: erro de credencial conta uma falha; senha certa (com ou sem 2FA pela frente) zera. */
export async function aoTerminarLogin(email: string, retorno: unknown, ip: string | null, agora = new Date()): Promise<void> {
  const usuario = await db().user.findUnique({ where: { email: normalizar(email) }, select: { id: true, name: true } });
  if (!usuario) {
    // E-mail que não existe: não há conta para travar. Fica no log (tentativa de adivinhar e-mail).
    if (retorno instanceof APIError) log.warn({ ip }, 'login com e-mail desconhecido');
    return;
  }
  if (retorno instanceof APIError) {
    if (retorno.statusCode !== 401) return; // travada (403), limite (429)… não contam de novo
    const { security } = await configuracao();
    // Incremento atômico: lido e somado em memória, tentativas em paralelo (o hash da senha roda no pool do libuv e
    // terminam juntas) contavam como uma só, e o limite deixava passar várias vezes mais palpites por trava.
    const { failedLogins: falhas } = await db().user.update({ where: { id: usuario.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    // Trava quem chegou ao limite; das que passaram juntas do limite, só uma (a que zerou a contagem) registra a trava.
    const travar =
      falhas >= security.lockoutAfter &&
      (
        await db().user.updateMany({
          where: { id: usuario.id, failedLogins: { gte: security.lockoutAfter } },
          data: { failedLogins: 0, lockedUntil: new Date(agora.getTime() + MINUTOS_DE_TRAVA * 60_000) },
        })
      ).count === 1;
    await auditar({
      atorId: null,
      atorNome: 'desconhecido',
      acao: travar ? 'login.travado' : 'login.falhou',
      alvo: usuario.name,
      detalhe: travar ? `${security.lockoutAfter} senhas erradas seguidas: conta travada por ${MINUTOS_DE_TRAVA} min` : `senha errada (${Math.min(falhas, security.lockoutAfter)} de ${security.lockoutAfter})`,
      ip,
    });
    return;
  }
  await db().user.update({ where: { id: usuario.id }, data: { failedLogins: 0, lockedUntil: null } });
  const pede2fa = typeof retorno === 'object' && retorno !== null && 'twoFactorRedirect' in retorno;
  await auditar({ atorId: usuario.id, atorNome: usuario.name, acao: pede2fa ? 'login.senha-ok' : 'login.ok', alvo: usuario.name, detalhe: pede2fa ? 'senha certa; falta a verificação em duas etapas' : '', ip });
}
