'use client';
// Primeiro acesso em três passos: proprietário (com o token do link ou do log) → códigos de recuperação → app
// autenticador. O link pronto traz o token no fragmento (`#token=…`, que não vai ao servidor): o campo some sozinho.
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { CodigosDeRecuperacao, ConfirmarAutenticador } from '@/components/autenticador';
import { Lampada } from '@/components/pecas';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { useResultado, type Resultado } from '@/components/resultado';
import { authCliente } from '@/lib/auth-cliente';
import { NIVEIS, nivelDaSenha, problemaDaSenha, TAMANHO_MINIMO } from '@/lib/senha';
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
  const nivel = nivelDaSenha(senha, email);
  const n = NIVEIS[nivel] ?? NIVEIS[0];
  return (
    <div className="pw-meter" aria-live="polite">
      <span className="pw-meter__bar">
        <i style={{ width: senha ? `${(nivel + 1) * 20}%` : 0, background: `var(--${n.lampada})` }} />
      </span>
      <span className="t-xs">{senha ? n.rotulo : `Mínimo de ${TAMANHO_MINIMO} caracteres`}</span>
    </div>
  );
}

export function FormularioDePrimeiroAcesso() {
  const { mostrar, conferir } = useResultado();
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
    campoSenha.setCustomValidity(problemaDaSenha(campoSenha.value, email) ?? '');
    if (!conferir(form)) return;
    const dados = new FormData(form);
    // Três chamadas em sequência (criar, abrir a sessão, gerar o autenticador): a primeira que não der certo devolve o
    // que mostrar, e o botão volta ao normal em qualquer saída, inclusive se o servidor não responder.
    const r = await chamar(async (): Promise<Resultado | Protecao> => {
      const desfecho = await criarInstancia({ token: String(dados.get('token')), nome: String(dados.get('name')), email: String(dados.get('email')), senha: String(dados.get('password')) });
      if (!desfecho.ok) return { ok: false, titulo: 'Não foi possível criar a instância', mensagem: desfecho.mensagem };
      // Abre a sessão pela API (não pela ação do servidor: ver acoes.ts) e gera o segredo e os 10 códigos. O 2FA só
      // liga quando o primeiro código for confirmado.
      const senhaDigitada = String(dados.get('password'));
      const entrada = await authCliente.signIn.email({ email: String(dados.get('email')).trim().toLowerCase(), password: senhaDigitada });
      if (entrada.error) return { ok: false, titulo: 'Conta criada, mas a sessão não abriu', mensagem: 'Entre pela tela de entrada com o e-mail e a senha que você acabou de criar.' };
      const { data, error } = await authCliente.twoFactor.enable({ password: senhaDigitada });
      if (error || !data || !('totpURI' in data)) {
        return { ok: false, titulo: 'Conta criada; falta a verificação em duas etapas', mensagem: 'Não consegui gerar o autenticador agora. Entre no painel e ligue em Segurança da conta.', botao: 'Entendi' };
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
      mostrar({ ok: false, titulo: 'Código incorreto', mensagem: 'Confira o relógio do celular: o código muda a cada 30 segundos.' });
      return false;
    }
    irParaOPainel();
    return true;
  }

  if (passo === 'codigos' && protecao) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Quase lá</span>
          <h2>Guarde os códigos de recuperação</h2>
          <p>Se você perder o celular do autenticador, cada código entra uma vez. Eles não aparecem de novo.</p>
        </header>
        <CodigosDeRecuperacao codigos={protecao.codigos} aoContinuar={() => setPasso('autenticador')} />
      </>
    );
  }

  if (passo === 'autenticador' && protecao) {
    return (
      <>
        <header className="auth__head">
          <span className="t-label">Último passo</span>
          <h2>App autenticador</h2>
          <p>Leia o QR com o app (Google Authenticator, 1Password, Aegis…) e digite o código que ele mostrar.</p>
        </header>
        <ConfirmarAutenticador totpURI={protecao.totpURI} aoConfirmar={confirmar} rotuloDoBotao="Ativar e entrar no painel" />
        <p className="auth__switch">
          <button type="button" className="link" onClick={irParaOPainel}>
            Fazer depois
          </button>{' '}
          (dá para ligar em Segurança da conta)
        </p>
      </>
    );
  }

  return (
    <>
      <header className="auth__head">
        <span className="t-label">Primeira execução</span>
        <h2>Criar a conta do proprietário</h2>
        <p>Não existe senha padrão: a primeira conta é sua.</p>
      </header>
      <form className="form" noValidate onSubmit={criar}>
        {tokenDoLink ? (
          <p className="setup-token">
            <Lampada tipo="go" />
            <span>Token de primeiro acesso veio no link.</span>
            <input type="hidden" name="token" value={tokenDoLink} />
            <button type="button" className="link" onClick={esquecerTokenDoLink}>
              Digitar outro
            </button>
          </p>
        ) : (
          <div className="field">
            <label htmlFor="s-token">Token de primeiro acesso</label>
            <input className="input input--mono" id="s-token" name="token" required autoComplete="off" spellCheck={false} />
            <span className="field__hint">
              Prova que você tem acesso ao servidor. Sai pronto, num link, no fim do deploy e no log da app.
            </span>
          </div>
        )}
        <div className="field">
          <label htmlFor="s-name">Seu nome</label>
          <input className="input" id="s-name" name="name" required minLength={2} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="s-email">E-mail</label>
          <input className="input" id="s-email" name="email" type="email" required autoComplete="email" onChange={(e) => setEmail(e.currentTarget.value)} />
        </div>
        <div className="field">
          <label htmlFor="s-pass">Senha do painel</label>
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
              Criando…
            </>
          ) : (
            'Criar conta e continuar'
          )}
        </button>
        <p className="field__hint">
          Depois: códigos de recuperação e app autenticador. Guarde uma cópia da <code>MR_MASTER_KEY</code> fora do servidor: sem ela, o cofre não abre.
        </p>
      </form>
    </>
  );
}
