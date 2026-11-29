'use client';
// Aceitar o convite em três passos, como o primeiro acesso: senha → códigos de recuperação → app autenticador.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { semResposta, tentar, useEnvio } from '@/components/envio';
import { useResultado, type Resultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosDoLogin } from '@/i18n/login';
import { rico } from '@/i18n/rico';
import { authCliente } from '@/lib/auth-cliente';
import { problemaDaSenha, TAMANHO_MINIMO } from '@/lib/senha';
import { MedidorDeSenha, PassosDeProtecao } from '../primeiro-acesso/formulario';
import { acaoAceitarConvite } from './acoes';

type Protecao = { totpURI: string; codigos: string[] };

export function FormularioDoConvite({ token, nome, email, papel, descricaoDoPapel }: { token: string; nome: string; email: string; papel: string; descricaoDoPapel: string }) {
  const { mostrar, conferir } = useResultado();
  const textos = useTextos(textosDoLogin);
  const t = textos.convite;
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
    const problema = problemaDaSenha(campoSenha.value, email);
    campoSenha.setCustomValidity(problema ? textos.recusas[problema] : '');
    campoConfirma.setCustomValidity(campoConfirma.value && campoConfirma.value !== campoSenha.value ? t.diferentes : '');
    if (!conferir(form)) return;
    const senhaDigitada = campoSenha.value;
    // Três chamadas em sequência (aceitar, abrir a sessão, gerar o autenticador): a primeira que não der certo devolve o
    // que mostrar, e o botão volta ao normal em qualquer saída, inclusive se o servidor não responder.
    const r = await chamar(async (): Promise<Resultado | Protecao> => {
      const desfecho = await acaoAceitarConvite(token, senhaDigitada);
      if (!desfecho.ok) return { ok: false, titulo: t.naoAceitou, mensagem: desfecho.mensagem };
      const entrada = await authCliente.signIn.email({ email: desfecho.email, password: senhaDigitada });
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
        <h2>{t.ola(nome.split(' ')[0] ?? nome)}</h2>
        <p>{rico(t.entraComo(papel, descricaoDoPapel))}</p>
      </header>
      <form className="form" noValidate onSubmit={aceitar}>
        <div className="field">
          <label htmlFor="cv-email">{t.email}</label>
          <input className="input" id="cv-email" type="email" value={email} readOnly autoComplete="username" />
          <span className="field__hint">{t.emailDica}</span>
        </div>
        <div className="field">
          <label htmlFor="cv-senha">
            {t.senha} <span className="field__req">*</span>
          </label>
          <input
            className="input"
            id="cv-senha"
            name="password"
            type="password"
            required
            minLength={TAMANHO_MINIMO}
            autoComplete="new-password"
            data-label={t.senhaCurto}
            onChange={(e) => {
              setSenha(e.currentTarget.value);
              e.currentTarget.setCustomValidity('');
            }}
          />
          <MedidorDeSenha senha={senha} email={email} />
        </div>
        <div className="field">
          <label htmlFor="cv-confirma">
            {t.repita} <span className="field__req">*</span>
          </label>
          <input className="input" id="cv-confirma" name="confirma" type="password" required autoComplete="new-password" data-label={t.repitaCurto} onChange={(e) => e.currentTarget.setCustomValidity('')} />
        </div>
        <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {t.criando}
            </>
          ) : (
            t.aceitar
          )}
        </button>
      </form>
    </>
  );
}
