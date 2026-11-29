'use client';
// Entrar: senha → (se a conta tiver) código do autenticador ou de recuperação. Ou a chave de acesso (passkey), que
// pula as duas etapas. Termina em redirecionamento: só a RECUSA abre modal; o sucesso é a tela seguinte.
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { Icone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDoLogin } from '@/i18n/login';
import type { TextosDoLogin } from '@/i18n/pt/login';
import { rico } from '@/i18n/rico';
import { authCliente } from '@/lib/auth-cliente';

type Erro = { status?: number; code?: string; message?: string } | null | undefined;

function motivo(erro: Erro, t: TextosDoLogin['entrar']): { titulo: string; mensagem: string } {
  // A mensagem da trava vem pronta do servidor (com a hora em que a conta destrava), já no idioma do pedido.
  if (erro?.code === 'CONTA_TRAVADA' || erro?.status === 403) return { titulo: t.contaTravada, mensagem: erro?.message ?? t.contaTravadaTexto };
  if (erro?.status === 429) return { titulo: t.muitasTentativas, mensagem: t.muitasTentativasTexto };
  if (erro?.status === 401 || erro?.code === 'INVALID_EMAIL_OR_PASSWORD') return { titulo: t.incorretos, mensagem: t.incorretosTexto };
  return { titulo: t.naoEntrou, mensagem: erro?.message ?? t.naoEntrouTexto };
}

export function FormularioDeEntrada({ volta }: { volta: string }) {
  const { mostrar, conferir, avisar } = useResultado();
  const textos = useTextos(textosDoLogin);
  const t = textos.entrar;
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
    if (error) return mostrar({ ok: false, ...motivo(error, t) });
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
      const c = textos.codigo;
      return mostrar({ ok: false, titulo: recuperacao ? c.recuperacaoRecusada : c.incorreto, mensagem: recuperacao ? c.recuperacaoRecusadaTexto : c.incorretoTexto });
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
    if (/cancel|abort|not ?allowed/i.test(`${codigoDoErro} ${error.message ?? ''}`)) return avisar(t.chaveCancelada, 'info');
    mostrar({ ok: false, titulo: t.chaveRecusada, mensagem: t.chaveRecusadaTexto });
  }

  if (etapa === 'codigo') {
    const c = textos.codigo;
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{c.sobretitulo}</span>
          <h2>{c.titulo}</h2>
          <p>{recuperacao ? c.deRecuperacao : c.doAutenticador}</p>
        </header>
        <form className="form" noValidate onSubmit={conferirCodigo}>
          <div className="field">
            <label htmlFor="c-code">{recuperacao ? c.rotuloDeRecuperacao : c.rotulo}</label>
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
                title={c.seisDigitos}
                onChange={(e) => {
                  e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
                  if (e.currentTarget.value.length === 6) e.currentTarget.form?.requestSubmit();
                }}
              />
            )}
            {!recuperacao && <span className="field__hint">{c.muda}</span>}
          </div>
          <label className="check">
            <input type="checkbox" name="trust" />
            {c.confiar}
          </label>
          <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
            {enviando ? (
              <>
                <span className="spinner" aria-hidden="true" />
                {t.verificando}
              </>
            ) : (
              c.entrar
            )}
          </button>
        </form>
        <div className="row row-between row-wrap auth__links">
          <button type="button" className="link t-sm" onClick={() => setEtapa('senha')}>
            {c.voltar}
          </button>
          <button
            type="button"
            className="link t-sm"
            onClick={() => {
              setRecuperacao((r) => !r);
              setTimeout(() => codigo.current?.focus(), 30);
            }}
          >
            {recuperacao ? c.usarAutenticador : c.usarRecuperacao}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="auth__head">
        <span className="t-label">{t.sobretitulo}</span>
        <h2>{t.titulo}</h2>
        <p>{t.texto}</p>
      </header>
      <form className="form" noValidate onSubmit={entrarComSenha}>
        <div className="field">
          <label htmlFor="l-email">{t.email}</label>
          <input className="input" id="l-email" name="email" type="email" required autoComplete="username webauthn" />
          <span className="field__error">{t.emailInvalido}</span>
        </div>
        <div className="field">
          <div className="row row-between">
            <label htmlFor="l-pass">{t.senha}</label>
            <button type="button" className="link t-xs" onClick={() => mostrar({ ok: true, titulo: t.recuperacao, mensagem: rico(t.recuperacaoTexto) })}>
              {t.esqueci}
            </button>
          </div>
          <div className="input-group">
            <input className="input" id="l-pass" name="password" type={verSenha ? 'text' : 'password'} required autoComplete="current-password" />
            <button type="button" className="btn btn--icon" aria-label={verSenha ? t.esconderSenha : t.mostrarSenha} onClick={() => setVerSenha((v) => !v)}>
              <Icone nome={verSenha ? 'eye-off' : 'eye'} />
            </button>
          </div>
        </div>
        <label className="check">
          <input type="checkbox" name="keep" defaultChecked />
          {t.manter}
        </label>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {t.verificando}
            </>
          ) : (
            t.continuar
          )}
        </button>
      </form>
      <div className="auth__alt">
        <span>{t.ou}</span>
      </div>
      <button type="button" className="btn btn--block" onClick={entrarComChave}>
        <Icone nome="key" />
        {t.comChave}
      </button>
    </>
  );
}
