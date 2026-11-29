'use client';
// Entrar: senha → (se a conta tiver) código do autenticador ou de recuperação. Ou a chave de acesso (passkey), que
// pula as duas etapas. Termina em redirecionamento: só a RECUSA abre modal; o sucesso é a tela seguinte.
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Icone } from '@/components/icone';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { authCliente } from '@/lib/auth-cliente';

type Erro = { status?: number; code?: string; message?: string } | null | undefined;

function motivo(erro: Erro): { titulo: string; mensagem: string } {
  if (erro?.code === 'CONTA_TRAVADA' || erro?.status === 403) return { titulo: 'Conta travada', mensagem: erro?.message ?? 'Muitas senhas erradas seguidas.' };
  if (erro?.status === 429) return { titulo: 'Muitas tentativas', mensagem: 'Espere alguns minutos antes de tentar de novo.' };
  if (erro?.status === 401 || erro?.code === 'INVALID_EMAIL_OR_PASSWORD')
    return { titulo: 'E-mail ou senha incorretos', mensagem: 'Confira e tente de novo. Depois de 5 erros seguidos, a conta trava por 15 minutos (a chave de acesso continua entrando).' };
  return { titulo: 'Não foi possível entrar', mensagem: erro?.message ?? 'O servidor não respondeu. Tente de novo em instantes.' };
}

export function FormularioDeEntrada({ volta }: { volta: string }) {
  const { mostrar, conferir, avisar } = useResultado();
  const roteador = useRouter();
  // O servidor monta o painel com o cookie novo: navegar + refresh, sem recarregar a página.
  const irPara = (destino: string) => {
    roteador.replace(destino);
    roteador.refresh();
  };
  const [etapa, setEtapa] = useState<'senha' | 'codigo'>('senha');
  const [recuperacao, setRecuperacao] = useState(false);
  const [enviando, chamar] = useEnvio();
  const [verSenha, setVerSenha] = useState(false);
  const codigo = useRef<HTMLInputElement>(null);

  async function entrarComSenha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!conferir(form)) return;
    const dados = new FormData(form);
    const r = await chamar(() =>
      authCliente.signIn.email({
        email: String(dados.get('email')),
        password: String(dados.get('password')),
        rememberMe: dados.get('keep') === 'on',
      }),
    );
    if (semResposta(r)) return mostrar(r);
    const { data, error } = r;
    if (error) return mostrar({ ok: false, ...motivo(error) });
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
      setEtapa('codigo');
      setTimeout(() => codigo.current?.focus(), 30);
      return;
    }
    irPara(volta);
  }

  async function conferirCodigo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!conferir(form)) return;
    const dados = new FormData(form);
    const code = String(dados.get('code')).trim();
    const trustDevice = dados.get('trust') === 'on';
    const r = await chamar(async () => (recuperacao ? await authCliente.twoFactor.verifyBackupCode({ code, trustDevice }) : await authCliente.twoFactor.verifyTotp({ code, trustDevice })));
    if (semResposta(r)) return mostrar(r);
    const { error } = r;
    if (error) {
      return mostrar({
        ok: false,
        titulo: recuperacao ? 'Código de recuperação recusado' : 'Código incorreto',
        mensagem: recuperacao ? 'Cada código de recuperação entra uma vez só. Confira se não usou este antes.' : 'Confira o relógio do celular: o código muda a cada 30 segundos.',
      });
    }
    irPara(volta);
  }

  async function entrarComChave() {
    const r = await tentar(() => authCliente.signIn.passkey());
    if (semResposta(r)) return mostrar(r);
    const { error } = r;
    if (!error) return irPara(volta);
    // Fechar a janela do navegador não é erro: é a pessoa desistindo.
    const codigoDoErro = 'code' in error ? error.code : '';
    if (/cancel|abort|not ?allowed/i.test(`${codigoDoErro} ${error.message ?? ''}`)) return avisar('Entrada com chave de acesso cancelada.', 'info');
    mostrar({ ok: false, titulo: 'Chave de acesso recusada', mensagem: 'Esta chave não está cadastrada nesta conta, ou o navegador não conseguiu usá-la. Entre com a senha.' });
  }

  if (etapa === 'codigo') {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Passo 2 de 2</span>
          <h2>Verificação em duas etapas</h2>
          <p>{recuperacao ? 'Digite um dos códigos de recuperação que você guardou.' : 'Digite o código de 6 dígitos do seu app autenticador.'}</p>
        </header>
        <form className="form" noValidate onSubmit={conferirCodigo}>
          <div className="field">
            <label htmlFor="c-code">{recuperacao ? 'Código de recuperação' : 'Código'}</label>
            {recuperacao ? (
              <input ref={codigo} key="rec" className="input" id="c-code" name="code" required autoComplete="off" placeholder="xxxxx-xxxxx" />
            ) : (
              <input
                ref={codigo}
                key="totp"
                className="input otp"
                id="c-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                title="6 dígitos"
                onChange={(e) => {
                  e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
                  if (e.currentTarget.value.length === 6) e.currentTarget.form?.requestSubmit();
                }}
              />
            )}
            {!recuperacao && <span className="field__hint">O código muda a cada 30 segundos.</span>}
          </div>
          <label className="check">
            <input type="checkbox" name="trust" />
            Não pedir de novo neste navegador por 30 dias
          </label>
          <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
            {enviando ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Verificando…
              </>
            ) : (
              'Entrar no painel'
            )}
          </button>
        </form>
        <div className="row row-between row-wrap auth__links">
          <button type="button" className="link t-sm" onClick={() => setEtapa('senha')}>
            Voltar
          </button>
          <button
            type="button"
            className="link t-sm"
            onClick={() => {
              setRecuperacao((r) => !r);
              setTimeout(() => codigo.current?.focus(), 30);
            }}
          >
            {recuperacao ? 'Usar o código do autenticador' : 'Usar código de recuperação'}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="auth__head">
        <span className="t-label">Painel de controle</span>
        <h2>Entrar</h2>
        <p>Use a conta de proprietário ou a que recebeu por convite.</p>
      </header>
      <form className="form" noValidate onSubmit={entrarComSenha}>
        <div className="field">
          <label htmlFor="l-email">E-mail</label>
          <input className="input" id="l-email" name="email" type="email" required autoComplete="username webauthn" />
          <span className="field__error">Informe um e-mail válido.</span>
        </div>
        <div className="field">
          <div className="row row-between">
            <label htmlFor="l-pass">Senha</label>
            <button
              type="button"
              className="link t-xs"
              onClick={() =>
                mostrar({
                  ok: true,
                  titulo: 'Recuperação de acesso',
                  mensagem: (
                    <>
                      Sem servidor de e-mail, a recuperação é local: no servidor, rode <code>pnpm senha:redefinir</code>. Se você tem uma chave de acesso cadastrada, entre por ela.
                    </>
                  ),
                })
              }
            >
              Esqueci a senha
            </button>
          </div>
          <div className="input-group">
            <input className="input" id="l-pass" name="password" type={verSenha ? 'text' : 'password'} required autoComplete="current-password" />
            <button type="button" className="btn btn--icon" aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setVerSenha((v) => !v)}>
              <Icone nome={verSenha ? 'eye-off' : 'eye'} />
            </button>
          </div>
        </div>
        <label className="check">
          <input type="checkbox" name="keep" defaultChecked />
          Manter conectado por 12 horas neste navegador
        </label>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Verificando…
            </>
          ) : (
            'Continuar'
          )}
        </button>
      </form>
      <div className="auth__alt">
        <span>ou</span>
      </div>
      <button type="button" className="btn btn--block" onClick={entrarComChave}>
        <Icone nome="key" />
        Entrar com chave de acesso
      </button>
    </>
  );
}
