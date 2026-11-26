'use client';
// Primeiro acesso em três passos: proprietário (com o token do log) → códigos de recuperação → app autenticador.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CodigosDeRecuperacao, ConfirmarAutenticador } from '@/components/autenticador';
import { useResultado } from '@/components/resultado';
import { authCliente } from '@/lib/auth-cliente';
import { NIVEIS, nivelDaSenha, problemaDaSenha, TAMANHO_MINIMO } from '@/lib/senha';
import { criarInstancia } from './acoes';

type Protecao = { totpURI: string; codigos: string[] };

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
  const [enviando, setEnviando] = useState(false);
  const [senha, setSenha] = useState('');
  const [email, setEmail] = useState('');
  const [protecao, setProtecao] = useState<Protecao | null>(null);

  async function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const campoSenha = form.elements.namedItem('password') as HTMLInputElement;
    campoSenha.setCustomValidity(problemaDaSenha(campoSenha.value, email) ?? '');
    if (!conferir(form)) return;
    const dados = new FormData(form);
    setEnviando(true);
    const desfecho = await criarInstancia({ token: String(dados.get('token')), nome: String(dados.get('name')), email: String(dados.get('email')), senha: String(dados.get('password')) });
    if (!desfecho.ok) {
      setEnviando(false);
      return mostrar({ ok: false, titulo: 'Não foi possível criar a instância', mensagem: desfecho.mensagem });
    }
    // Abre a sessão pela API (não pela ação do servidor: ver acoes.ts) e gera o segredo e os 10 códigos. O 2FA só
    // liga quando o primeiro código for confirmado.
    const senhaDigitada = String(dados.get('password'));
    const entrada = await authCliente.signIn.email({ email: String(dados.get('email')).trim().toLowerCase(), password: senhaDigitada });
    if (entrada.error) {
      setEnviando(false);
      return mostrar({ ok: false, titulo: 'Conta criada, mas a sessão não abriu', mensagem: 'Entre pela tela de entrada com o e-mail e a senha que você acabou de criar.' });
    }
    const { data, error } = await authCliente.twoFactor.enable({ password: senhaDigitada });
    setEnviando(false);
    if (error || !data || !('totpURI' in data)) {
      return mostrar({ ok: false, titulo: 'Conta criada; falta a verificação em duas etapas', mensagem: 'Não consegui gerar o autenticador agora. Entre no painel e ligue em Segurança da conta.', botao: 'Entendi' });
    }
    setProtecao({ totpURI: data.totpURI, codigos: data.backupCodes });
    setPasso('codigos');
  }

  async function confirmar(codigo: string): Promise<boolean> {
    const { error } = await authCliente.twoFactor.verifyTotp({ code: codigo });
    if (error) {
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
        <h2>Configurar a instância</h2>
        <p>Não existe senha padrão: você cria a conta de proprietário agora.</p>
      </header>
      <form className="form" noValidate onSubmit={criar}>
        <ol className="setup-steps">
          <li>
            <span className="t-label">1 · Prova de que a instância é sua</span>
            <div className="field">
              <label htmlFor="s-token">Token de primeiro acesso</label>
              <input className="input input--mono" id="s-token" name="token" required autoComplete="off" spellCheck={false} />
              <span className="field__hint">
                Está no log do servidor (<code>docker logs</code> ou o terminal do <code>pnpm dev</code>). Um reinício gera outro.
              </span>
            </div>
          </li>
          <li>
            <span className="t-label">2 · Proprietário</span>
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
          </li>
          <li>
            <span className="t-label">3 · Cofre</span>
            <p className="t-sm t-muted">
              As credenciais das contas ficam cifradas com a chave-mestra do ambiente (<code>MR_MASTER_KEY</code>). Guarde uma cópia dela fora deste servidor: sem ela, o cofre não abre.
            </p>
          </li>
        </ol>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Criando…
            </>
          ) : (
            'Criar instância'
          )}
        </button>
      </form>
    </>
  );
}
