'use client';
// Menu de ações de um item (os "…" da linha da tabela). Overlay pequeno: não trava a rolagem nem põe fundo na tela;
// fecha por clique fora, Esc, escolha ou rolagem. Dentro de tabela com rolagem própria (`.table-wrap`) ele seria
// cortado, então flutua (`menu--float`) ancorado no botão.
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Icone, type NomeDoIcone } from './icone';

export type ItemDoMenu = '-' | { rotulo: string; icone?: NomeDoIcone; perigo?: boolean; href?: string; aoEscolher?: () => void };

export function MenuDeAcoes({ rotulo, itens, esquerda }: { rotulo: string; itens: ItemDoMenu[]; esquerda?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [flutuante, setFlutuante] = useState<CSSProperties | null>(null);
  const ancora = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ancora.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    const rolou = () => setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    if (flutuante) window.addEventListener('scroll', rolou, true);
    menu.current?.querySelector<HTMLElement>('.menu__item')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', rolou, true);
    };
  }, [aberto, flutuante]);

  function alternar() {
    if (aberto) return setAberto(false);
    const b = botao.current;
    if (b?.closest('.table-wrap')) {
      const r = b.getBoundingClientRect();
      const largura = 240;
      const alturaEstimada = 44 * itens.length + 16;
      const embaixo = r.bottom + 6 + alturaEstimada < window.innerHeight;
      setFlutuante({ left: Math.max(8, Math.min(window.innerWidth - largura - 8, r.right - largura)), top: embaixo ? r.bottom + 6 : Math.max(8, r.top - alturaEstimada - 6) });
    } else setFlutuante(null);
    setAberto(true);
  }

  return (
    <div className="menu-anchor" ref={ancora}>
      <button ref={botao} type="button" className="btn btn--ghost btn--icon btn--sm" aria-haspopup="menu" aria-expanded={aberto} aria-controls={id} aria-label={rotulo} onClick={(e) => (e.stopPropagation(), alternar())}>
        <Icone nome="more" />
      </button>
      <div ref={menu} className={`menu${esquerda ? ' menu--left' : ''}${flutuante ? ' menu--float' : ''}`} id={id} role="menu" hidden={!aberto} style={flutuante ?? undefined} onClick={(e) => e.stopPropagation()}>
        {itens.map((item, i) =>
          item === '-' ? (
            <div key={i} className="menu__sep" role="separator" />
          ) : item.href ? (
            <Link key={i} className={`menu__item${item.perigo ? ' menu__item--danger' : ''}`} role="menuitem" href={item.href} onClick={() => setAberto(false)}>
              <Icone nome={item.icone ?? 'chevron-right'} />
              {item.rotulo}
            </Link>
          ) : (
            <button
              key={i}
              type="button"
              className={`menu__item${item.perigo ? ' menu__item--danger' : ''}`}
              role="menuitem"
              onClick={() => {
                setAberto(false);
                item.aoEscolher?.();
              }}
            >
              <Icone nome={item.icone ?? 'chevron-right'} />
              {item.rotulo}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
