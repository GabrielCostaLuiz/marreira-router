'use client';
// Aceitar o convite em três passos, como o primeiro acesso: senha → códigos de recuperação → app autenticador.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CodigosDeRecuperacao, ConfirmarAutenticador } from '@/components/autenticador';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { useResultado, type Resultado } from '@/components/resultado';
import { authCliente } from '@/lib/auth-cliente';
import { problemaDaSenha, TAMANHO_MINIMO } from '@/lib/senha';
import { MedidorDeSenha } from '../primeiro-acesso/formulario';
import { acaoAceitarConvite } from './acoes';

type Protecao = { totpURI: string; codigos: string[] };

export function FormularioDoConvite({ token, nome, email, papel, descricaoDoPapel }: { token: string; nome: string; email: string; papel: string; descricaoDoPapel: string }) {
  const { mostrar, conferir } = useResultado();
  const roteador = useRouter();
  const irParaOPainel = () => {
    roteador.replace('/');
    roteador.refresh();
  };
  const [passo, setPasso] = useState<'conta' | 'codigos' | 'autenticador'>('conta');
  const [enviando, chamar] = useEnvio();
  const [senha, setSenha] = useState('');
  const [protecao, setProtecao] = useState<Protecao | null>(null);

  async function aceitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const campoSenha = form.elements.namedItem('password') as HTMLInputElement;
    const campoConfirma = form.elements.namedItem('confirma') as HTMLInputElement;
    campoSenha.setCustomValidity(problemaDaSenha(campoSenha.value, email) ?? '');
    campoConfirma.setCustomValidity(campoConfirma.value && campoConfirma.value !== campoSenha.value ? 'As duas senhas não são iguais.' : '');
    if (!conferir(form)) return;
    const senhaDigitada = campoSenha.value;
    // Três chamadas em sequência (aceitar, abrir a sessão, gerar o autenticador): a primeira que não der certo devolve o
    // que mostrar, e o botão volta ao normal em qualquer saída, inclusive se o servidor não responder.
    const r = await chamar(async (): Promise<Resultado | Protecao> => {
      const desfecho = await acaoAceitarConvite(token, senhaDigitada);
      if (!desfecho.ok) return { ok: false, titulo: 'Não foi possível aceitar o convite', mensagem: desfecho.mensagem };
      const entrada = await authCliente.signIn.email({ email: desfecho.email, password: senhaDigitada });
      if (entrada.error) return { ok: false, titulo: 'Conta criada, mas a sessão não abriu', mensagem: 'Entre pela tela de entrada com o seu e-mail e a senha que você acabou de criar.' };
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
        <span className="t-label">Convite para a equipe</span>
        <h2>Olá, {nome.split(' ')[0]}</h2>
        <p>
          Você entra como <strong>{papel.toLowerCase()}</strong>: {descricaoDoPapel.charAt(0).toLowerCase() + descricaoDoPapel.slice(1)}
        </p>
      </header>
      <form className="form" noValidate onSubmit={aceitar}>
        <div className="field">
          <label htmlFor="cv-email">E-mail</label>
          <input className="input" id="cv-email" type="email" value={email} readOnly autoComplete="username" />
          <span className="field__hint">Veio do convite. Para usar outro, peça um convite novo.</span>
        </div>
        <div className="field">
          <label htmlFor="cv-senha">
            Crie a sua senha do painel <span className="field__req">*</span>
          </label>
          <input
            className="input"
            id="cv-senha"
            name="password"
            type="password"
            required
            minLength={TAMANHO_MINIMO}
            autoComplete="new-password"
            data-label="Senha"
            onChange={(e) => {
              setSenha(e.currentTarget.value);
              e.currentTarget.setCustomValidity('');
            }}
          />
          <MedidorDeSenha senha={senha} email={email} />
        </div>
        <div className="field">
          <label htmlFor="cv-confirma">
            Repita a senha <span className="field__req">*</span>
          </label>
          <input className="input" id="cv-confirma" name="confirma" type="password" required autoComplete="new-password" data-label="Repetição da senha" onChange={(e) => e.currentTarget.setCustomValidity('')} />
        </div>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Criando a conta…
            </>
          ) : (
            'Aceitar e criar a conta'
          )}
        </button>
      </form>
    </>
  );
}
