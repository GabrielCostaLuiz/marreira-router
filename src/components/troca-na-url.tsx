'use client';
// Navegação que só muda a BUSCA da URL (?aba=, ?periodo=, ?provedor=): a página é a mesma, então o Next não mostra o
// loading.tsx, e o clique ficava parado até o servidor responder (meio segundo até um servidor distante). Aqui o alvo acende na
// hora e o corpo vira o esqueleto do destino enquanto a resposta não chega; quando ela chega, entra o conteúdo novo.
//
//   <TrocaNaUrl ativo={aba}>
//     <nav className="tabs">… <LinkDaTroca alvo="equipe" href="?aba=equipe" className="tab">Equipe</LinkDaTroca> …</nav>
//     <CorpoDaTroca esqueletos={{ equipe: <EsqueletoDaEquipe /> }}>{corpo}</CorpoDaTroca>
//   </TrocaNaUrl>
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ComponentProps, type MouseEvent, type ReactNode } from 'react';

type Troca = { ativo: string; destino: string | null; pendente: boolean; ir: (href: string, alvo: string) => void };

const Contexto = createContext<Troca | null>(null);

function useTroca(): Troca {
  const troca = useContext(Contexto);
  if (!troca) throw new Error('LinkDaTroca e CorpoDaTroca vivem dentro de um TrocaNaUrl');
  return troca;
}

export function TrocaNaUrl({ ativo, children }: { ativo: string; children: ReactNode }) {
  const roteador = useRouter();
  const [pendente, iniciar] = useTransition();
  const [destino, setDestino] = useState<string | null>(null);
  const ir = (href: string, alvo: string) => {
    setDestino(alvo);
    iniciar(() => roteador.push(href, { scroll: false }));
  };
  return <Contexto.Provider value={{ ativo, destino, pendente, ir }}>{children}</Contexto.Provider>;
}

/** Link que troca só a busca: acende na hora (`aria-current`). Ctrl, Shift e o botão do meio abrem noutra aba, como sempre. */
export function LinkDaTroca({ alvo, href, onClick, children, ...resto }: { alvo: string; href: string } & Omit<ComponentProps<typeof Link>, 'href'>) {
  const { ativo, destino, pendente, ir } = useTroca();
  const aceso = (pendente && destino ? destino : ativo) === alvo;
  // Num `.seg` ou `.tabs` que rola por dentro (celular), o item aceso nunca fica escondido do lado de fora.
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const item = ref.current;
    const caixa = item?.parentElement;
    if (!aceso || !item || !caixa || caixa.scrollWidth <= caixa.clientWidth) return;
    const a = item.getBoundingClientRect();
    const b = caixa.getBoundingClientRect();
    if (a.right > b.right) caixa.scrollLeft += a.right - b.right + 8;
    else if (a.left < b.left) caixa.scrollLeft -= b.left - a.left + 8;
  }, [aceso]);
  const aoClicar = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (alvo !== ativo || pendente) ir(href, alvo);
  };
  return (
    <Link {...resto} ref={ref} href={href} aria-current={aceso ? 'page' : undefined} onClick={aoClicar}>
      {children}
    </Link>
  );
}

/** O trecho que muda com a busca: vira o esqueleto do destino (ou o `esqueleto` único) enquanto a troca está a caminho. */
export function CorpoDaTroca({ esqueletos, esqueleto, children }: { esqueletos?: Record<string, ReactNode>; esqueleto?: ReactNode; children: ReactNode }) {
  const { destino, pendente } = useTroca();
  if (!pendente || !destino) return children;
  const substituto = esqueletos?.[destino] ?? esqueleto;
  return substituto === undefined ? children : <div className="stack-6" aria-busy="true">{substituto}</div>;
}

/**
 * Para o loading.tsx, que não recebe a busca: escolhe o esqueleto pelo valor do parâmetro na URL (quem chega por um
 * link direto para `?aba=equipe` vê o esqueleto da Equipe, não o da aba padrão).
 */
export function EsqueletoPelaBusca({ parametro, padrao, porValor }: { parametro: string; padrao: string; porValor: Record<string, ReactNode> }) {
  const valor = useSearchParams().get(parametro) ?? padrao;
  return porValor[valor] ?? porValor[padrao];
}
