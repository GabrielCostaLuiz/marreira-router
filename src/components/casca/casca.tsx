'use client';
// Casca do painel (o `shell.js` do protótipo): trilho de áreas, menu da área, topo com migalhas, busca (Ctrl+K),
// endereço da API e menu da conta (com a troca de idioma), mais tema claro/escuro. Os caminhos vêm de `navegacao.ts`
// e os textos, do dicionário (`src/i18n/pt/casca.ts`).
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AREAS, areaDa, caminhoDa, telaDoCaminho, type Tela } from '@/app/(painel)/navegacao';
import { Dialogo } from '@/components/dialogo';
import { semResposta, tentar } from '@/components/envio';
import { Icone, Marca, type NomeDoIcone } from '@/components/icone';
import { useResultado } from '@/components/resultado';
import { aplicarTema, temaAtual } from '@/components/tema-cliente';
import { textosDaCasca } from '@/i18n/casca';
import { useIdioma, useTextos, useTrocarIdioma } from '@/i18n/cliente';
import { IDIOMAS, NOME_DO_IDIOMA } from '@/i18n/idioma';
import type { TextosDaCasca } from '@/i18n/pt/casca';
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

function Paleta({ aberta, aoFechar, comandos, navegar, t }: { aberta: boolean; aoFechar: () => void; comandos: Comando[]; navegar: (caminho: string) => void; t: TextosDaCasca['paleta'] }) {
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
            {t.buscar}
          </span>
          <input
            ref={campo}
            placeholder={t.campo}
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
              <strong>{t.nadaEncontrado}</strong>
              <p>{t.dica}</p>
            </div>
          )}
        </div>
      </div>
    </Dialogo>
  );
}

function MenuDaConta({ usuario, aoSair, t }: { usuario: UsuarioDaCasca; aoSair: () => void; t: TextosDaCasca['conta'] }) {
  const idioma = useIdioma();
  const trocarIdioma = useTrocarIdioma();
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
      <button type="button" className="user-btn" aria-haspopup="menu" aria-expanded={aberto} aria-controls="menu-da-conta" aria-label={t.rotulo(usuario.nome)} onClick={() => setAberto((a) => !a)}>
        <span className="avatar">{iniciais(usuario.nome)}</span>
      </button>
      <div className="menu" id="menu-da-conta" role="menu" hidden={!aberto}>
        <div className="menu__label">
          <strong className="user-name">{usuario.nome}</strong>
          <span className="t-xs t-faint">
            {usuario.papelRotulo} · {usuario.doisFatores ? t.doisFatoresAtivo : t.doisFatoresDesligado}
          </span>
        </div>
        <div className="menu__sep" />
        <Link className="menu__item" role="menuitem" href={caminhoDa('security')} onClick={() => setAberto(false)}>
          {t.seguranca}
        </Link>
        <div className="menu__sep" />
        {/* Cada nome no próprio idioma, com o `lang` dele: o leitor de tela pronuncia certo. */}
        <div role="group" aria-labelledby="menu-da-conta-idioma">
          <div className="menu__label t-xs t-faint" id="menu-da-conta-idioma">
            {t.idioma}
          </div>
          {IDIOMAS.map((i) => (
            <button
              key={i}
              type="button"
              className="menu__item"
              role="menuitemradio"
              aria-checked={i === idioma}
              lang={i}
              onClick={() => {
                setAberto(false);
                if (i !== idioma) trocarIdioma(i);
              }}
            >
              <span className="grow">{NOME_DO_IDIOMA[i]}</span>
              {i === idioma ? <Icone nome="check" /> : null}
            </button>
          ))}
        </div>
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
          {t.sair}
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
  const t = useTextos(textosDaCasca);
  const idioma = useIdioma();
  const trocarIdioma = useTrocarIdioma();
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
  const area = areas.find((a) => a.id === areaDa(tela).id) ?? areas[0];
  const daArea = area ? t.areas[area.id] : null;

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
      ...areas.flatMap((a) => a.telas.map((x) => ({ grupo: t.paleta.irPara, rotulo: t.telas[x.id], icone: x.icone, caminho: x.caminho, dica: t.areas[a.id].grupo }))),
      { grupo: t.paleta.acoes, rotulo: t.paleta.alternarTema, icone: 'sun', executar: alternarTema },
      ...IDIOMAS.filter((i) => i !== idioma).map((i): Comando => ({ grupo: t.paleta.acoes, rotulo: t.paleta.usarIdioma(NOME_DO_IDIOMA[i]), icone: 'globe', executar: () => trocarIdioma(i) })),
    ],
    [areas, alternarTema, t, idioma, trocarIdioma],
  );

  async function sair() {
    // Sem resposta, a sessão continua aberta no servidor: avisa, em vez de ir para a entrada como se tivesse saído.
    const r = await tentar(() => authCliente.signOut());
    if (semResposta(r)) return avisar(t.saida.semResposta, 'stop');
    roteador.replace('/entrar');
    roteador.refresh();
  }

  return (
    <>
      <div className="app">
        <nav className="rail" aria-label={t.trilho.rotulo}>
          <Link className="rail__brand" href="/" aria-label={t.trilho.marca}>
            <Marca />
          </Link>
          <div className="rail__areas">
            {areas.map((a) => (
              <Link key={a.id} className="rail__item" href={a.telas[0]?.caminho ?? '/'} aria-current={a === area ? 'true' : undefined} title={t.trilho.dicaDaArea(t.areas[a.id].grupo, t.areas[a.id].descricao)}>
                <span className="rail__icon">
                  <Icone nome={a.icone} />
                </span>
                <span>{t.areas[a.id].curto}</span>
              </Link>
            ))}
          </div>
          <div className="rail__foot">
            <button type="button" className="rail__btn" onClick={alternarTema} aria-label={tema === 'dark' ? t.trilho.usarTemaClaro : t.trilho.usarTemaEscuro}>
              <span className="rail__icon">
                <Icone nome={tema === 'dark' ? 'sun' : 'moon'} />
              </span>
              <span>{tema === 'dark' ? t.trilho.claro : t.trilho.escuro}</span>
            </button>
          </div>
        </nav>

        <div className="frame">
          <aside className="sidebar" aria-label={t.menu.rotulo}>
            <div className="sidebar__head">
              <div className="sidebar__title">
                <strong>{daArea?.grupo}</strong>
                <span>{daArea?.descricao}</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--icon btn--sm"
                aria-label={t.menu.recolher}
                title={t.menu.recolher}
                onClick={() => (estreito() ? setMenuAberto(false) : recolher(true))}
              >
                <Icone nome="sidebar" />
              </button>
            </div>
            <nav className="sidebar__nav" aria-label={t.menu.telasDaArea}>
              <div className="nav-group">
                {area?.telas.map((x) => (
                  <Link key={x.id} className="nav-item" href={x.caminho} aria-current={x.id === tela?.id ? 'page' : undefined}>
                    <Icone nome={x.icone} />
                    <span>{t.telas[x.id]}</span>
                  </Link>
                ))}
              </div>
            </nav>
            <div className="sidebar__foot">
              <div className="row">
                <span className="lamp lamp--go lamp--pulse" aria-hidden="true" />
                <span>{t.menu.roteando}</span>
                <span>v{versao}</span>
              </div>
            </div>
          </aside>

          <div className="main">
            <header className="topbar">
              <button type="button" className="btn btn--ghost btn--icon topbar__menu" aria-label={t.menu.mostrar} onClick={() => (estreito() ? setMenuAberto((m) => !m) : recolher(false))}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <nav className="crumbs" aria-label={t.topo.voceEstaEm}>
                <span>{daArea?.grupo}</span>
                <Icone nome="chevron-right" />
                <strong>{tela ? t.telas[tela.id] : t.topo.pagina}</strong>
              </nav>
              <div className="topbar__spacer" />
              <button type="button" className="search-trigger" aria-label={t.topo.buscarComAtalho} onClick={() => setPaleta(true)}>
                <Icone nome="search" />
                <span className="search-trigger__text">{t.topo.buscar}</span>
                <kbd>Ctrl K</kbd>
              </button>
              <button
                type="button"
                className="endpoint-pill"
                title={t.topo.copiarOEndereco}
                onClick={() =>
                  navigator.clipboard?.writeText(`${window.location.origin}/v1`).then(
                    () => avisar(t.topo.enderecoCopiado),
                    () => avisar(t.topo.naoCopiou, 'stop'),
                  )
                }
              >
                <span className="lamp lamp--go lamp--pulse" aria-hidden="true" />
                <span className="endpoint-pill__addr">{enderecoDaApi}</span>
                <span className="sr-only">{t.topo.copiarEndereco}</span>
              </button>
              <MenuDaConta usuario={usuario} aoSair={() => setConfirmarSaida(true)} t={t.conta} />
            </header>
            <main className="view" id="view" tabIndex={-1}>
              {children}
            </main>
          </div>
        </div>
      </div>
      <div className="scrim" onClick={() => setMenuAberto(false)} />

      <Paleta aberta={paleta} aoFechar={() => setPaleta(false)} comandos={comandos} navegar={(c) => roteador.push(c)} t={t.paleta} />

      <Dialogo aberto={confirmarSaida} aoFechar={() => setConfirmarSaida(false)} rotuloId="dlg-sair">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-sair">{t.saida.titulo}</h2>
            <p>{t.saida.texto}</p>
          </div>
        </header>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={() => setConfirmarSaida(false)} autoFocus>
            {t.saida.cancelar}
          </button>
          <button type="button" className="btn btn--primary" onClick={sair}>
            {t.saida.sair}
          </button>
        </footer>
      </Dialogo>
    </>
  );
}
