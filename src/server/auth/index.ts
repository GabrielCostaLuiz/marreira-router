// Login do painel (better-auth): e-mail e senha, verificação em duas etapas (TOTP, com códigos de recuperação) e
// chave de acesso (passkey). Sem cadastro público: a primeira conta nasce no primeiro acesso (com o token impresso no
// log) e as outras por convite. Construído sob demanda: importar este módulo não abre banco nem cofre (o build do
// Next importa as rotas sem ambiente).
import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { urlPublica } from '@/lib/url';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { auditoriaDoLogin } from './auditoria-do-login';
import { conferirTravaAntesDoLogin } from './trava';

export const NOME_DO_APP = 'Marreira Router';
export const TAMANHO_MINIMO_DA_SENHA = 12;
/** Cabeçalho com o IP do cliente que o NOSSO handler põe (o do cliente é descartado): base do limite por IP. */
export const CABECALHO_DO_IP = 'x-mr-ip-do-cliente';

function criarAuth() {
  const origem = urlPublica();
  return betterAuth({
    appName: NOME_DO_APP,
    baseURL: origem,
    basePath: '/api/auth',
    secret: cofre().segredoDoLogin(),
    trustedOrigins: [origem],
    database: prismaAdapter(db(), { provider: 'postgresql' }),
    // Rotas do better-auth que o painel não usa e que pulariam as nossas regras: trocar o próprio nome forjava o "quem
    // fez" da auditoria (ela grava o nome), e trocar ou definir senha por aqui pulava a régua de força (`problemaDaSenha`).
    // Senha e perfil mudam pelas ações do painel, que auditam; o resto não tem tela.
    disabledPaths: ['/update-user', '/change-password', '/set-password', '/change-email', '/delete-user', '/link-social', '/unlink-account'],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: TAMANHO_MINIMO_DA_SENHA,
      maxPasswordLength: 256,
    },
    user: {
      additionalFields: {
        role: { type: 'string', input: false, defaultValue: 'viewer' },
      },
    },
    account: { modelName: 'authAccount' },
    session: { expiresIn: 12 * 3600, updateAge: 3600 },
    rateLimit: {
      enabled: true,
      storage: 'memory',
      window: 60,
      max: 120,
      customRules: {
        '/sign-in/email': { window: 900, max: 20 },
        '/two-factor/verify-totp': { window: 900, max: 20 },
        '/two-factor/verify-backup-code': { window: 900, max: 10 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: [CABECALHO_DO_IP] },
      useSecureCookies: origem.startsWith('https://'),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/email') await conferirTravaAntesDoLogin(String(ctx.body?.email ?? ''));
      }),
    },
    plugins: [
      twoFactor({ issuer: NOME_DO_APP, backupCodeOptions: { amount: 10, length: 10 } }),
      passkey({ rpID: new URL(origem).hostname, rpName: NOME_DO_APP, origin: origem }),
      // Depois do twoFactor e do passkey: é o único lugar que vê o retorno final de cada entrada (ver o arquivo).
      auditoriaDoLogin({ cabecalhoDoIp: CABECALHO_DO_IP }),
      nextCookies(), // por último: deixa as server actions gravarem o cookie da sessão
    ],
  });
}

export type Auth = ReturnType<typeof criarAuth>;

const globalComAuth = globalThis as typeof globalThis & { __mrAuth?: Auth };

export function auth(): Auth {
  globalComAuth.__mrAuth ??= criarAuth();
  return globalComAuth.__mrAuth;
}
