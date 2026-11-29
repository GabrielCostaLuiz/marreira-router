'use client';
// Primeiro acesso em três passos: proprietário (com o token do link ou do log) → códigos de recuperação → app
// autenticador. O link pronto traz o token no fragmento (`#token=…`, que não vai ao servidor): o campo some sozinho.
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { CodigosDeRecuperacao, ConfirmarAutenticador } from '@/components/autenticador';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { Lampada } from '@/components/pecas';
import { useResultado, type Resultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDoLogin } from '@/i18n/login';
import { rico } from '@/i18n/rico';
import { authCliente } from '@/lib/auth-cliente';
import { fusoDoNavegador } from '@/lib/fuso-do-navegador';
import { LAMPADA_DO_NIVEL, nivelDaSenha, problemaDaSenha, TAMANHO_MINIMO } from '@/lib/senha';
import { tokenDoFragmento } from '@/lib/url';
import { criarInstancia } from './acoes';

type Protecao = { totpURI: string; codigos: string[] };

// O fragmento só existe no navegador: no servidor o campo aparece, e some na hidratação se o link trouxe o token.
const assinarFragmento = (aviso: () => void) => {
  window.addEventListener('hashchange', aviso);
  return () => window.removeEventListener('hashchange', aviso);
};
/** Link vencido (a app reiniciou): tira o token da barra de endereço e o campo volta para digitar. */
function esquecerTokenDoLink() {
  history.replaceState(null, '', window.location.pathname);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function MedidorDeSenha({ senha, email }: { senha: string; email: string }) {
  const t = useTextos(textosDoLogin).senha;
  const nivel = nivelDaSenha(senha, email);
  return (
    <div className="pw-meter" aria-live="polite">
      <span className="pw-meter__bar">
        <i style={{ width: senha ? `${(nivel + 1) * 20}%` : 0, background: `var(--${LAMPADA_DO_NIVEL[nivel] ?? LAMPADA_DO_NIVEL[0]})` }} />
      </span>
      <span className="t-xs">{senha ? (t.niveis[nivel] ?? t.niveis[0]) : t.minimo}</span>
    </div>
  );
}

export function FormularioDePrimeiroAcesso() {
  const { mostrar, conferir } = useResultado();
  const textos = useTextos(textosDoLogin);
  const t = textos.primeiroAcesso;
  const roteador = useRouter();
  const irParaOPainel = () => {
    roteador.replace('/');
    roteador.refresh();
  };
  const [passo, setPasso] = useState<'conta' | 'codigos' | 'autenticador'>('conta');
  const [enviando, chamar] = useEnvio();
  const [senha, setSenha] = useState('');
  const [email, setEmail] = useState('');
  const [protecao, setProtecao] = useState<Protecao | null>(null);
  const tokenDoLink = tokenDoFragmento(useSyncExternalStore(assinarFragmento, () => window.location.hash, () => ''));

  async function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const campoSenha = form.elements.namedItem('password') as HTMLInputElement;
    const problema = problemaDaSenha(campoSenha.value, email);
    campoSenha.setCustomValidity(problema ? textos.recusas[problema] : '');
    if (!conferir(form)) return;
    const dados = new FormData(form);
    // Três chamadas em sequência (criar, abrir a sessão, gerar o autenticador): a primeira que não der certo devolve o
    // que mostrar, e o botão volta ao normal em qualquer saída, inclusive se o servidor não responder.
    const r = await chamar(async (): Promise<Resultado | Protecao> => {
      const desfecho = await criarInstancia({ token: String(dados.get('token')), nome: String(dados.get('name')), email: String(dados.get('email')), senha: String(dados.get('password')), fuso: fusoDoNavegador() });
      if (!desfecho.ok) return { ok: false, titulo: t.naoCriou, mensagem: desfecho.mensagem };
      // Abre a sessão pela API (não pela ação do servidor: ver acoes.ts) e gera o segredo e os 10 códigos. O 2FA só
      // liga quando o primeiro código for confirmado.
      const senhaDigitada = String(dados.get('password'));
      const entrada = await authCliente.signIn.email({ email: String(dados.get('email')).trim().toLowerCase(), password: senhaDigitada });
      if (entrada.error) return { ok: false, titulo: textos.protecao.semSessao, mensagem: t.semSessaoTexto };
      const { data, error } = await authCliente.twoFactor.enable({ password: senhaDigitada });
      if (error || !data || !('totpURI' in data)) {
        return { ok: false, titulo: textos.protecao.semAutenticador, mensagem: textos.protecao.semAutenticadorTexto, botao: textos.protecao.entendi };
      }
      return { totpURI: data.totpURI, codigos: data.backupCodes };
    });
    if ('ok' in r) return mostrar(r);
    setProtecao(r);
    setPasso('codigos');
  }

  async function confirmar(codigo: string): Promise<boolean> {
    const r = await tentar(() => authCliente.twoFactor.verifyTotp({ code: codigo }));
    if (semResposta(r)) {
      mostrar(r);
      return false;
    }
    if (r.error) {
      mostrar({ ok: false, titulo: textos.codigo.incorreto, mensagem: textos.codigo.incorretoTexto });
      return false;
    }
    irParaOPainel();
    return true;
  }

  if (passo !== 'conta' && protecao) return <PassosDeProtecao passo={passo} protecao={protecao} aoAvancar={() => setPasso('autenticador')} aoConfirmar={confirmar} aoPular={irParaOPainel} />;

  return (
    <>
      <header className="auth__head">
        <span className="t-label">{t.sobretitulo}</span>
        <h2>{t.titulo}</h2>
        <p>{t.texto}</p>
      </header>
      <form className="form" noValidate onSubmit={criar}>
        {tokenDoLink ? (
          <p className="setup-token">
            <Lampada tipo="go" />
            <span>{t.tokenNoLink}</span>
            <input type="hidden" name="token" value={tokenDoLink} />
            <button type="button" className="link" onClick={esquecerTokenDoLink}>
              {t.digitarOutro}
            </button>
          </p>
        ) : (
          <div className="field">
            <label htmlFor="s-token">{t.token}</label>
            <input className="input input--mono" id="s-token" name="token" required autoComplete="off" spellCheck={false} />
            <span className="field__hint">{t.tokenDica}</span>
          </div>
        )}
        <div className="field">
          <label htmlFor="s-name">{t.nome}</label>
          <input className="input" id="s-name" name="name" required minLength={2} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="s-email">{t.email}</label>
          <input className="input" id="s-email" name="email" type="email" required autoComplete="email" onChange={(e) => setEmail(e.currentTarget.value)} />
        </div>
        <div className="field">
          <label htmlFor="s-pass">{t.senha}</label>
          <input
            className="input"
            id="s-pass"
            name="password"
            type="password"
            required
            minLength={TAMANHO_MINIMO}
            autoComplete="new-password"
            onChange={(e) => {
              setSenha(e.currentTarget.value);
              e.currentTarget.setCustomValidity('');
            }}
          />
          <MedidorDeSenha senha={senha} email={email} />
        </div>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {t.criando}
            </>
          ) : (
            t.criar
          )}
        </button>
        <p className="field__hint">{rico(t.depois)}</p>
      </form>
    </>
  );
}

/** Os dois passos depois de criar a conta, iguais no primeiro acesso e no convite: guardar os códigos e ligar o app. */
export function PassosDeProtecao({
  passo,
  protecao,
  aoAvancar,
  aoConfirmar,
  aoPular,
}: {
  passo: 'codigos' | 'autenticador';
  protecao: Protecao;
  aoAvancar: () => void;
  aoConfirmar: (codigo: string) => Promise<boolean>;
  aoPular: () => void;
}) {
  const t = useTextos(textosDoLogin).protecao;
  if (passo === 'codigos') {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">{t.quaseLa}</span>
          <h2>{t.guarde}</h2>
          <p>{t.guardeTexto}</p>
        </header>
        <CodigosDeRecuperacao codigos={protecao.codigos} aoContinuar={aoAvancar} />
      </>
    );
  }
  return (
    <>
      <header className="auth__head">
        <span className="t-label">{t.ultimoPasso}</span>
        <h2>{t.app}</h2>
        <p>{t.appTexto}</p>
      </header>
      <ConfirmarAutenticador totpURI={protecao.totpURI} aoConfirmar={aoConfirmar} rotuloDoBotao={t.ativar} />
      <p className="auth__switch">
        <button type="button" className="link" onClick={aoPular}>
          {t.depois}
        </button>{' '}
        {t.depoisTexto}
      </p>
    </>
  );
}
