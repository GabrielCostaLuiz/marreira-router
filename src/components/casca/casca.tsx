'use client';
// Casca do painel (o `shell.js` do protótipo): trilho de áreas, menu da área, topo com migalhas, busca (Ctrl+K),
// endereço da API e menu da conta, mais tema claro/escuro. Caminhos e rótulos vêm de `navegacao.ts`.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AREAS, areaDa, telaDoCaminho, type Tela } from '@/app/(painel)/navegacao';
import { Dialogo } from '@/components/dialogo';
import { semResposta, tentar } from '@/components/envio';
import { Icone, Marca, type NomeDoIcone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { aplicarTema, temaAtual } from '@/components/tema-cliente';
import { authCliente } from '@/lib/auth-cliente';
import { COOKIE_DO_MENU_RECOLHIDO, type Tema } from '@/lib/tema';

export type UsuarioDaCasca = { nome: string; email: string; papelRotulo: string; doisFatores: boolean };

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

type Comando = { grupo: string; rotulo: string; icone: NomeDoIcone; dica?: string; caminho?: string; executar?: () => void };

function Paleta({ aberta, aoFechar, comandos, navegar }: { aberta: boolean; aoFechar: () => void; comandos: Comando[]; navegar: (caminho: string) => void }) {
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const termo = semAcento(busca.trim());
  const mostrados = comandos.filter((c) => !termo || semAcento(`${c.rotulo} ${c.dica ?? ''} ${c.grupo}`).includes(termo)).slice(0, 40);
  const atual = Math.min(sel, Math.max(0, mostrados.length - 1));

  useEffect(() => {
    if (aberta) setTimeout(() => campo.current?.focus(), 30);
  }, [aberta]);

  const executar = (i: number) => {
    const c = mostrados[i];
    if (!c) return;
    aoFechar();
    if (c.executar) c.executar();
    else if (c.caminho) navegar(c.caminho);
  };

  let grupoAnterior = '';
  return (
    <Dialogo aberto={aberta} aoFechar={aoFechar} classe="dlg cmdk" rotuloId="cmdk-rotulo">
      <div className="dlg__body">
        <label className="cmdk__input">
          <Icone nome="search" />
          <span className="sr-only" id="cmdk-rotulo">
            Buscar
          </span>
          <input
            ref={campo}
            placeholder="Buscar tela ou ação…"
            autoComplete="off"
            spellCheck={false}
            value={busca}
            onChange={(e) => {
              setBusca(e.currentTarget.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSel(Math.min(mostrados.length - 1, atual + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSel(Math.max(0, atual - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executar(atual);
              }
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <div className="cmdk__list" role="listbox" ref={lista}>
          {mostrados.length ? (
            mostrados.map((c, i) => {
              const cabecalho = c.grupo !== grupoAnterior ? <div className="cmdk__group t-overline">{c.grupo}</div> : null;
              grupoAnterior = c.grupo;
              return (
                <div key={`${c.grupo}-${c.rotulo}`}>
                  {cabecalho}
                  <button type="button" className="cmdk__item" role="option" aria-selected={i === atual} onClick={() => executar(i)} onMouseEnter={() => setSel(i)}>
                    <Icone nome={c.icone} />
                    <span>{c.rotulo}</span>
                    {c.dica ? <small>{c.dica}</small> : null}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="empty">
              <Icone nome="search" />
              <strong>Nada encontrado</strong>
              <p>Tente o nome de uma tela, como “combos” ou “chaves”.</p>
            </div>
          )}
        </div>
      </div>
    </Dialogo>
  );
}

function MenuDaConta({ usuario, aoSair }: { usuario: UsuarioDaCasca; aoSair: () => void }) {
  const [aberto, setAberto] = useState(false);
  const ancora = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    // Overlay pequeno: fecha por clique fora e Esc, sem travar a rolagem nem pôr fundo na tela.
    const fora = (e: MouseEvent) => {
      if (!ancora.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  return (
    <div className="menu-anchor" ref={ancora}>
      <button type="button" className="user-btn" aria-haspopup="menu" aria-expanded={aberto} aria-controls="menu-da-conta" aria-label={`Conta: ${usuario.nome}`} onClick={() => setAberto((a) => !a)}>
        <span className="avatar">{iniciais(usuario.nome)}</span>
      </button>
      <div className="menu" id="menu-da-conta" role="menu" hidden={!aberto}>
        <div className="menu__label">
          <strong className="user-name">{usuario.nome}</strong>
          <span className="t-xs t-faint">
            {usuario.papelRotulo} · {usuario.doisFatores ? '2FA ativo' : '2FA desligado'}
          </span>
        </div>
        <div className="menu__sep" />
        <Link className="menu__item" role="menuitem" href="/seguranca" onClick={() => setAberto(false)}>
          Segurança da conta
        </Link>
        <div className="menu__sep" />
        <button
          type="button"
          className="menu__item menu__item--danger"
          role="menuitem"
          onClick={() => {
            setAberto(false);
            aoSair();
          }}
        >
          Sair
        </button>
      </div>
    </div>
  );
}

export function Casca({
  usuario,
  telasVisiveis,
  enderecoDaApi,
  versao,
  temaInicial,
  recolhidoInicial,
  children,
}: {
  usuario: UsuarioDaCasca;
  telasVisiveis: string[];
  enderecoDaApi: string;
  versao: string;
  temaInicial: Tema;
  recolhidoInicial: boolean;
  children: ReactNode;
}) {
  const caminho = usePathname();
  const roteador = useRouter();
  const { avisar } = useResultado();
  // O menu do celular fica aberto só no caminho em que foi aberto: navegar fecha sem efeito nenhum.
  const [menuAbertoEm, setMenuAbertoEm] = useState<string | null>(null);
  const menuAberto = menuAbertoEm === caminho;
  const setMenuAberto = (v: boolean | ((atual: boolean) => boolean)) => setMenuAbertoEm((typeof v === 'function' ? v(menuAberto) : v) ? caminho : null);
  const [recolhido, setRecolhido] = useState(recolhidoInicial);
  const [paleta, setPaleta] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [tema, setTema] = useState<Tema>(temaInicial);

  const visivel = useCallback((t: Tela) => telasVisiveis.includes(t.id), [telasVisiveis]);
  const areas = useMemo(() => AREAS.map((a) => ({ ...a, telas: a.telas.filter(visivel) })).filter((a) => a.telas.length), [visivel]);
  const tela = telaDoCaminho(caminho);
  const area = areas.find((a) => a.grupo === areaDa(tela).grupo) ?? areas[0];

  useEffect(() => {
    document.body.classList.toggle('is-side-collapsed', recolhido);
  }, [recolhido]);
  useEffect(() => {
    document.body.classList.toggle('nav-open', menuAberto);
  }, [menuAberto]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaleta(true);
      }
      if (e.key === 'Escape') setMenuAbertoEm(null);
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  const alternarTema = useCallback(() => {
    const novo: Tema = temaAtual() === 'dark' ? 'light' : 'dark';
    aplicarTema(novo);
    setTema(novo);
  }, []);
  const recolher = (v: boolean) => {
    setRecolhido(v);
    document.cookie = `${COOKIE_DO_MENU_RECOLHIDO}=${v ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };
  const estreito = () => window.matchMedia('(max-width: 960px)').matches;

  const comandos = useMemo<Comando[]>(
    () => [
      ...areas.flatMap((a) => a.telas.map((t) => ({ grupo: 'Ir para', rotulo: t.rotulo, icone: t.icone, caminho: t.caminho, dica: a.grupo }))),
      { grupo: 'Ações', rotulo: 'Alternar tema claro/escuro', icone: 'sun', executar: alternarTema },
    ],
    [areas, alternarTema],
  );

  async function sair() {
    // Sem resposta, a sessão continua aberta no servidor: avisa, em vez de ir para a entrada como se tivesse saído.
    const r = await tentar(() => authCliente.signOut());
    if (semResposta(r)) return avisar('Não foi possível sair: o servidor não respondeu. Tente de novo.', 'stop');
    roteador.replace('/entrar');
    roteador.refresh();
  }

  return (
    <>
      <div className="app">
        <nav className="rail" aria-label="Áreas do painel">
          <Link className="rail__brand" href="/" aria-label="Marreira Router, visão geral">
            <Marca />
          </Link>
          <div className="rail__areas">
            {areas.map((a) => (
              <Link key={a.grupo} className="rail__item" href={a.telas[0]?.caminho ?? '/'} aria-current={a === area ? 'true' : undefined} title={`${a.grupo}: ${a.descricao}`}>
                <span className="rail__icon">
                  <Icone nome={a.icone} />
                </span>
                <span>{a.curto}</span>
              </Link>
            ))}
          </div>
          <div className="rail__foot">
            <button type="button" className="rail__btn" onClick={alternarTema} aria-label={tema === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}>
              <span className="rail__icon">
                <Icone nome={tema === 'dark' ? 'sun' : 'moon'} />
              </span>
              <span>{tema === 'dark' ? 'Claro' : 'Escuro'}</span>
            </button>
          </div>
        </nav>

        <div className="frame">
          <aside className="sidebar" aria-label="Menu da área">
            <div className="sidebar__head">
              <div className="sidebar__title">
                <strong>{area?.grupo}</strong>
                <span>{area?.descricao}</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--icon btn--sm"
                aria-label="Recolher o menu"
                title="Recolher o menu"
                onClick={() => (estreito() ? setMenuAberto(false) : recolher(true))}
              >
                <Icone nome="sidebar" />
              </button>
            </div>
            <nav className="sidebar__nav" aria-label="Telas da área">
              <div className="nav-group">
                {area?.telas.map((t) => (
                  <Link key={t.id} className="nav-item" href={t.caminho} aria-current={t.id === tela?.id ? 'page' : undefined}>
                    <Icone nome={t.icone} />
                    <span>{t.rotulo}</span>
                  </Link>
                ))}
              </div>
            </nav>
            <div className="sidebar__foot">
              <div className="row">
                <span className="lamp lamp--go lamp--pulse" aria-hidden="true" />
                <span>Roteando</span>
                <span>v{versao}</span>
              </div>
            </div>
          </aside>

          <div className="main">
            <header className="topbar">
              <button type="button" className="btn btn--ghost btn--icon topbar__menu" aria-label="Mostrar o menu" onClick={() => (estreito() ? setMenuAberto((m) => !m) : recolher(false))}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <nav className="crumbs" aria-label="Você está em">
                <span>{area?.grupo}</span>
                <Icone nome="chevron-right" />
                <strong>{tela?.rotulo ?? 'Página'}</strong>
              </nav>
              <div className="topbar__spacer" />
              <button type="button" className="search-trigger" aria-label="Buscar ou ir para (Ctrl+K)" onClick={() => setPaleta(true)}>
                <Icone nome="search" />
                <span className="search-trigger__text">Buscar ou ir para…</span>
                <kbd>Ctrl K</kbd>
              </button>
              <button
                type="button"
                className="endpoint-pill"
                title="Copiar o endereço da API"
                onClick={() =>
                  navigator.clipboard?.writeText(`${window.location.origin}/v1`).then(
                    () => avisar('Endereço da API copiado.'),
                    () => avisar('Não consegui copiar o endereço.', 'stop'),
                  )
                }
              >
                <span className="lamp lamp--go lamp--pulse" aria-hidden="true" />
                <span className="endpoint-pill__addr">{enderecoDaApi}</span>
                <span className="sr-only">Copiar endereço da API</span>
              </button>
              <MenuDaConta usuario={usuario} aoSair={() => setConfirmarSaida(true)} />
            </header>
            <main className="view" id="view" tabIndex={-1}>
              {children}
            </main>
          </div>
        </div>
      </div>
      <div className="scrim" onClick={() => setMenuAberto(false)} />

      <Paleta aberta={paleta} aoFechar={() => setPaleta(false)} comandos={comandos} navegar={(c) => roteador.push(c)} />

      <Dialogo aberto={confirmarSaida} aoFechar={() => setConfirmarSaida(false)} rotuloId="dlg-sair">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-sair">Sair do painel?</h2>
            <p>Sua sessão neste navegador termina agora. O roteador continua atendendo as requisições normalmente.</p>
          </div>
        </header>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={() => setConfirmarSaida(false)} autoFocus>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={sair}>
            Sair
          </button>
        </footer>
      </Dialogo>
    </>
  );
}
