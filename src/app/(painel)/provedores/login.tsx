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
import type { DestinoDoLogin, InicioDoLogin, LoginConcluido } from '@/server/painel/login-oauth';
import { acaoCancelarLogin, acaoComecarLogin, acaoConcluirLogin, acaoConsultarLogin } from './acoes';

type Props = {
  upstreamId: string;
  nome: string;
  prefixo: string;
  /** Conta existente (entrar de novo) ou conta nova. */
  contaId?: string;
  /** Aviso de risco da assinatura (uso fora do app oficial), o mesmo do formulário de chave. */
  aviso?: string | null;
  aoConcluir: (r: LoginConcluido) => void;
  aoCancelar: () => void;
};

export function LoginDaConta({ upstreamId, nome, prefixo, contaId, aviso, aoConcluir, aoCancelar }: Props) {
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
      if (!r.ok) return falhar(r.titulo ?? 'O login não foi concluído', r.mensagem);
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
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'O login não começou', mensagem: r.mensagem });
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
      if (r.titulo === 'Código recusado' || r.titulo === 'Login não encontrado') return falhar(r.titulo, r.mensagem);
      return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível conectar', mensagem: r.mensagem });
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
                  <span>{aviso}</span>
                </div>
              </div>
            ) : null}
            <p className="t-muted">
              {contaId
                ? `Entre de novo na conta de ${nome}. O token novo substitui o anterior no cofre; o resto da conta (apelido, etiquetas, prioridade) fica como está.`
                : `Entre na sua conta de ${nome}. O token vai direto para o cofre cifrado e o roteador o renova sozinho antes de vencer.`}
            </p>
            {contaId ? null : (
              <div className="field">
                <label htmlFor="l-alias">Apelido da conta</label>
                <input
                  className="input input--mono"
                  id="l-alias"
                  name="alias"
                  pattern="[a-z0-9][a-z0-9\-]{1,23}"
                  title="2 a 24 caracteres: letras minúsculas, números e hífen"
                  autoComplete="off"
                  spellCheck={false}
                  value={apelido}
                  onChange={(e) => setApelido(e.currentTarget.value)}
                  placeholder="automático"
                />
                <span className="field__hint">
                  Em branco, vem do e-mail da conta. É o nome no seletor: <code>{`${prefixo}/modelo@${apelido || 'apelido'}`}</code>
                </span>
              </div>
            )}
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoCancelar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={ocupado}>
            <Icone nome="key" />
            {ocupado ? 'Começando…' : 'Entrar com a conta'}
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
                  Abra <a className="link" href={inicio.url} target="_blank" rel="noopener noreferrer">{new URL(inicio.url).host}</a> e entre na sua conta de {nome}.
                </span>
              </li>
              {inicio.codigo ? (
                <li>
                  <div className="stack-2">
                    <span>Digite este código quando o site pedir:</span>
                    <span className="login-codigo">
                      <CopiaEmLinha texto={inicio.codigo} rotulo="Copiar o código" />
                    </span>
                  </div>
                </li>
              ) : null}
              <li>
                <span>Autorize o acesso. Este painel percebe sozinho e conecta a conta.</span>
              </li>
            </ol>
            <Estado lamp="caution" pulsando>
              Aguardando a confirmação no site do provedor…
            </Estado>
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoCancelar}>
            Cancelar
          </button>
          <a className="btn btn--primary" href={inicio.url} target="_blank" rel="noopener noreferrer">
            <Icone nome="external" />
            Abrir o site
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
                Entre na sua conta de {nome} na aba que abriu. Não abriu?{' '}
                <a className="link" href={inicio.url} target="_blank" rel="noopener noreferrer">
                  Abrir o login
                </a>
                .
              </span>
            </li>
            {inicio.voltaSozinho ? (
              <li>
                <span>Ao terminar, o navegador volta para este painel e a conta conecta sozinha.</span>
              </li>
            ) : (
              <li>
                <span>
                  Ao terminar, o navegador vai para um endereço que começa com <code>{inicio.retorno}</code> e <strong>não carrega</strong>. É o
                  esperado: copie o endereço inteiro da barra e cole abaixo.
                </span>
              </li>
            )}
          </ol>
          {inicio.voltaSozinho ? (
            <Estado lamp="caution" pulsando>
              Aguardando o login…
            </Estado>
          ) : null}
          <div className="field">
            <label htmlFor="l-retorno">
              Endereço de volta {inicio.voltaSozinho ? null : <span className="field__req">*</span>}
            </label>
            <textarea
              className="input input--mono"
              id="l-retorno"
              name="retorno"
              required
              rows={3}
              spellCheck={false}
              autoComplete="off"
              placeholder={`${inicio.retorno}?code=…&state=…`}
            />
            <span className="field__hint">
              {inicio.voltaSozinho ? 'Só se o navegador não voltar sozinho. ' : ''}O código vale uma vez e expira em minutos.
            </span>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary" disabled={ocupado}>
          <Icone nome="check" />
          {ocupado ? 'Conectando…' : 'Conectar'}
        </button>
      </footer>
    </form>
  );
}
