// Auditoria do login e da segurança da conta, como plugin do better-auth posto DEPOIS do `twoFactor` e do `passkey`.
// Por que plugin: os hooks `after` da configuração rodam ANTES dos hooks dos plugins, então só daqui se vê o retorno
// final (o `twoFactorRedirect` que o plugin de 2FA põe no lugar da sessão). Pego na tela: o login que parou no 2FA
// era auditado como `login.ok`.
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { getSessionCookie } from 'better-auth/cookies';
import { auditar, type Evento } from '@/server/auditoria';
import { aoTerminarLogin } from './trava';

type Pessoa = { id: string; name: string };

const METODO_2FA: Record<string, 'app' | 'recuperacao'> = {
  '/two-factor/verify-totp': 'app',
  '/two-factor/verify-backup-code': 'recuperacao',
};

const CAMINHOS = new Set([
  '/sign-in/email',
  ...Object.keys(METODO_2FA),
  '/two-factor/disable',
  '/two-factor/generate-backup-codes',
  '/passkey/verify-registration',
  '/passkey/delete-passkey',
  '/passkey/verify-authentication',
]);

export function auditoriaDoLogin(opcoes: { cabecalhoDoIp: string }) {
  return {
    id: 'mr-auditoria-do-login',
    hooks: {
      before: [
        {
          // Na saída, quem sai só é conhecido antes: depois dela a sessão já não existe.
          matcher: (ctx) => ctx.path === '/sign-out',
          handler: createAuthMiddleware(async (ctx) => {
            const sessao = await getSessionFromCtx(ctx).catch(() => null);
            if (sessao) await auditar({ atorId: sessao.user.id, atorNome: sessao.user.name, acao: 'login.saiu', alvo: sessao.user.name, ip: ctx.headers?.get(opcoes.cabecalhoDoIp) ?? null });
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => CAMINHOS.has(ctx.path ?? ''),
          handler: createAuthMiddleware(async (ctx) => {
            const ip = ctx.headers?.get(opcoes.cabecalhoDoIp) ?? null;
            const retorno = ctx.context.returned;
            const deuCerto = retorno !== undefined && !(retorno instanceof APIError);
            // Quem fez: a sessão nova (entrada concluída, ou sessão girada ao ligar/desligar o 2FA) ou a da requisição.
            const quem = (): Pessoa | null => (ctx.context.newSession?.user ?? ctx.context.session?.user ?? null) as Pessoa | null;
            const registrar = (p: Pessoa | null, acao: string, detalhe: Evento['detalhe'] = '') =>
              p ? auditar({ atorId: p.id, atorNome: p.name, acao, alvo: p.name, detalhe, ip }) : Promise.resolve();

            if (ctx.path === '/sign-in/email') return void (await aoTerminarLogin(String(ctx.body?.email ?? ''), retorno, ip));

            const metodo = METODO_2FA[ctx.path ?? ''];
            if (metodo) {
              // Sem cookie de sessão, o código está CONCLUINDO uma entrada; com sessão, está ligando o 2FA.
              if (!getSessionCookie(ctx.headers ?? new Headers())) {
                if (deuCerto) return void (await registrar(quem(), 'login.ok', ({ acesso: t }) => t.senhaMais(t.metodo[metodo], Boolean(ctx.body?.trustDevice))));
                return void (await registrar(await donoDoCookieDe2fa(), 'login.2fa-falhou', ({ acesso: t }) => t.codigoRecusado(t.metodo[metodo])));
              }
              if (deuCerto && ctx.context.newSession) await registrar(quem(), '2fa.ligado', (t) => t.acesso.appConfirmado);
              return;
            }

            if (!deuCerto) return;
            if (ctx.path === '/two-factor/disable') return void (await registrar(quem(), '2fa.desligado'));
            if (ctx.path === '/two-factor/generate-backup-codes') return void (await registrar(quem(), '2fa.codigos-novos', (t) => t.acesso.codigosAnteriores));
            if (ctx.path === '/passkey/verify-registration') return void (await registrar(quem(), 'passkey.cadastrada', String(ctx.body?.name ?? '')));
            if (ctx.path === '/passkey/delete-passkey') return void (await registrar(quem(), 'passkey.removida'));
            if (ctx.path === '/passkey/verify-authentication') return void (await registrar(quem(), 'login.ok', (t) => t.acesso.chaveDeAcesso));

            /** Dono da entrada pendente (cookie assinado do 2FA → valor de verificação → usuário). */
            async function donoDoCookieDe2fa(): Promise<Pessoa | null> {
              const assinado = await ctx.getSignedCookie(ctx.context.createAuthCookie('two_factor').name, ctx.context.secret);
              const valor = assinado ? await ctx.context.internalAdapter.findVerificationValue(assinado) : null;
              return valor ? ((await ctx.context.internalAdapter.findUserById(valor.value)) as Pessoa | null) : null;
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
