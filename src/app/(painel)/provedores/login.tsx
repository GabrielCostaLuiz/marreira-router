'use client';
// Login pela conta da assinatura (OAuth), dentro do diálogo de conta: começa no servidor, mostra o caminho e espera.
//   navegador:   abre o login numa aba. Painel na própria máquina = volta sozinho (rota /callback, este modal fica
//                sabendo pela consulta); num servidor = a pessoa cola o endereço que não abriu.
//   dispositivo: mostra o código para digitar no site do provedor e consulta até ele liberar.
// O mesmo componente serve conta nova e "entrar de novo" numa conta que pede login.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { Estado } from '@/components/pecas';
import { semResposta, tentar } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDosProvedores } from '@/i18n/provedores';
import { rico } from '@/i18n/rico';
import { textosDoUpstream } from '@/i18n/upstream';
import type { DestinoDoLogin, InicioDoLogin, LoginConcluido } from '@/server/painel/login-oauth';
import { acaoCancelarLogin, acaoComecarLogin, acaoConcluirLogin, acaoConsultarLogin } from './acoes';
import type { AvisoDoProvedor } from '@/upstream/catalogo';

type Props = {
  upstreamId: string;
  nome: string;
  prefixo: string;
  /** Conta existente (entrar de novo) ou conta nova. */
  contaId?: string;
  /** Aviso de risco da assinatura (uso fora do app oficial), o mesmo do formulário de chave. */
  aviso?: AvisoDoProvedor | null;
  aoConcluir: (r: LoginConcluido) => void;
  aoCancelar: () => void;
};

export function LoginDaConta({ upstreamId, nome, prefixo, contaId, aviso, aoConcluir, aoCancelar }: Props) {
  const t = useTextos(textosDosProvedores);
  const c = useTextos(textosComuns);
  const upstream = useTextos(textosDoUpstream);
  const { mostrar, conferir } = useResultado();
  const [inicio, setInicio] = useState<InicioDoLogin | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [apelido, setApelido] = useState('');
  const concluido = useRef(false);
  // O login em andamento, para cancelar no servidor ao fechar o modal (o código pendente some na hora).
  const emAndamento = useRef<string | null>(null);

  useEffect(
    () => () => {
      const id = emAndamento.current;
      if (id && !concluido.current) void tentar(() => acaoCancelarLogin(id));
    },
    [],
  );

  function terminar(r: LoginConcluido) {
    concluido.current = true;
    emAndamento.current = null;
    aoConcluir(r);
  }

  function falhar(titulo: string, mensagem: string) {
    emAndamento.current = null;
    setInicio(null);
    mostrar({ ok: false, titulo, mensagem });
  }

  // Consulta: código de dispositivo liberado, ou o retorno concluído pela rota /callback (painel na mesma máquina).
  const consultaAtiva = inicio !== null && (inicio.fluxo === 'dispositivo' || inicio.voltaSozinho);
  const intervaloMs = inicio?.fluxo === 'dispositivo' ? Math.max(2, inicio.intervaloS) * 1000 : 2000;
  const loginId = inicio?.id ?? null;
  useEffect(() => {
    if (!consultaAtiva || !loginId) return;
    let parar = false;
    let relogio: ReturnType<typeof setTimeout>;
    let semRespostaSeguidas = 0;
    const consultar = async () => {
      const r = await tentar(() => acaoConsultarLogin(loginId));
      if (parar) return;
      // A espera pode durar 15 minutos: uma consulta que não chegou ao servidor não cancela o login. Tenta de novo, e
      // só desiste depois de 5 seguidas. (Antes a consulta rejeitava e o modal ficava em "Aguardando…" para sempre.)
      if (semResposta(r) && ++semRespostaSeguidas < 5) {
        relogio = setTimeout(consultar, intervaloMs);
        return;
      }
      if (!r.ok) return falhar(r.titulo ?? t.login.naoConcluido, r.mensagem);
      semRespostaSeguidas = 0;
      if (r.dados.estado === 'pronto') return terminar(r.dados);
      relogio = setTimeout(consultar, intervaloMs);
    };
    relogio = setTimeout(consultar, intervaloMs);
    return () => {
      parar = true;
      clearTimeout(relogio);
    };
    // falhar/terminar só mudam com o login, que já está nas dependências
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultaAtiva, loginId, intervaloMs]);

  async function comecar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const destino: DestinoDoLogin = contaId ? { tipo: 'conta', contaId } : { tipo: 'nova', alias: apelido.trim(), rotulo: '' };
    setOcupado(true);
    const r = await tentar(() => acaoComecarLogin(upstreamId, destino));
    setOcupado(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.login.naoComecou, mensagem: r.mensagem });
    emAndamento.current = r.dados.id;
    setInicio(r.dados);
    // Abre o login direto (o clique ainda vale como gesto do usuário na maioria dos navegadores); bloqueado, o link
    // continua na tela.
    window.open(r.dados.url, '_blank', 'noopener,noreferrer');
  }

  async function colar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!inicio || !conferir(form)) return;
    setOcupado(true);
    const r = await tentar(() => acaoConcluirLogin(inicio.id, String(new FormData(form).get('retorno') ?? '')));
    setOcupado(false);
    if (!r.ok) {
      // Endereço sem código ou de outro login: o login continua de pé, dá para colar de novo. Código recusado: recomeça.
      if (r.codigo === 'loginCodigoRecusado' || r.codigo === 'loginExpirado' || r.codigo === 'loginRetornoDesconhecido') return falhar(r.titulo ?? t.conta.naoFoiPossivelConectar, r.mensagem);
      return mostrar({ ok: false, titulo: r.titulo ?? t.conta.naoFoiPossivelConectar, mensagem: r.mensagem });
    }
    terminar(r.dados);
  }

  if (!inicio) {
    return (
      <form noValidate onSubmit={comecar} className="dlg__form">
        <div className="dlg__body">
          <div className="stack-4">
            {aviso ? (
              <div className="callout callout--caution">
                <Icone nome="alert" />
                <div className="callout__body">
                  <span>{upstream.avisos[aviso]}</span>
                </div>
              </div>
            ) : null}
            <p className="t-muted">{contaId ? t.login.entrarDeNovo(nome) : t.login.entrar(nome)}</p>
            {contaId ? null : (
              <div className="field">
                <label htmlFor="l-alias">{t.conta.apelido}</label>
                <input
                  className="input input--mono"
                  id="l-alias"
                  name="alias"
                  pattern="[a-z0-9][a-z0-9\-]{1,23}"
                  title={t.conta.apelidoRegra}
                  autoComplete="off"
                  spellCheck={false}
                  value={apelido}
                  onChange={(e) => setApelido(e.currentTarget.value)}
                  placeholder={t.login.apelidoExemplo}
                />
                <span className="field__hint">
                  {t.login.apelidoEmBranco} {t.conta.nomeNoSeletor}: <code>{t.conta.seletor(prefixo, apelido || t.conta.apelidoPadrao)}</code>
                </span>
              </div>
            )}
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoCancelar}>
            {c.cancelar}
          </button>
          <button type="submit" className="btn btn--primary" disabled={ocupado}>
            <Icone nome="key" />
            {ocupado ? t.login.comecando : t.login.entrarComAConta}
          </button>
        </footer>
      </form>
    );
  }

  if (inicio.fluxo === 'dispositivo') {
    return (
      <div className="dlg__form">
        <div className="dlg__body">
          <div className="stack-4">
            <ol className="login-passos">
              <li>
                <span>
                  {t.login.dispositivo.abra} <a className="link" href={inicio.url} target="_blank" rel="noopener noreferrer">{new URL(inicio.url).host}</a> {t.login.dispositivo.eEntre(nome)}
                </span>
              </li>
              {inicio.codigo ? (
                <li>
                  <div className="stack-2">
                    <span>{t.login.dispositivo.digiteOCodigo}</span>
                    <span className="login-codigo">
                      <CopiaEmLinha texto={inicio.codigo} rotulo={t.login.dispositivo.copiarCodigo} />
                    </span>
                  </div>
                </li>
              ) : null}
              <li>
                <span>{t.login.dispositivo.autorize}</span>
              </li>
            </ol>
            <Estado lamp="caution" pulsando>
              {t.login.dispositivo.aguardando}
            </Estado>
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoCancelar}>
            {c.cancelar}
          </button>
          <a className="btn btn--primary" href={inicio.url} target="_blank" rel="noopener noreferrer">
            <Icone nome="external" />
            {t.login.dispositivo.abrirSite}
          </a>
        </footer>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={colar} className="dlg__form">
      <div className="dlg__body">
        <div className="stack-4">
          <ol className="login-passos">
            <li>
              <span>
                {t.login.navegador.entreNaAba(nome)}{' '}
                <a className="link" href={inicio.url} target="_blank" rel="noopener noreferrer">
                  {t.login.navegador.abrirLogin}
                </a>
                .
              </span>
            </li>
            {inicio.voltaSozinho ? (
              <li>
                <span>{t.login.navegador.voltaSozinho}</span>
              </li>
            ) : (
              <li>
                <span>{rico(t.login.navegador.colar(inicio.retorno))}</span>
              </li>
            )}
          </ol>
          {inicio.voltaSozinho ? (
            <Estado lamp="caution" pulsando>
              {t.login.navegador.aguardando}
            </Estado>
          ) : null}
          <div className="field">
            <label htmlFor="l-retorno">
              {t.login.navegador.enderecoDeVolta} {inicio.voltaSozinho ? null : <span className="field__req">*</span>}
            </label>
            <textarea
              className="input input--mono"
              id="l-retorno"
              name="retorno"
              required
              rows={3}
              spellCheck={false}
              autoComplete="off"
              placeholder={t.login.navegador.enderecoExemplo(inicio.retorno)}
            />
            <span className="field__hint">{t.login.navegador.dica(inicio.voltaSozinho)}</span>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={aoCancelar}>
          {c.cancelar}
        </button>
        <button type="submit" className="btn btn--primary" disabled={ocupado}>
          <Icone nome="check" />
          {ocupado ? t.login.navegador.conectando : t.login.navegador.conectar}
        </button>
      </footer>
    </form>
  );
}
