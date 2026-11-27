'use client';
// O único <dialog> do app: nativo, aberto por showModal() (top layer, foco preso, Esc, fundo inerte) e mantido
// montado para a animação de saída. O fundo para de rolar por um CONTADOR de aberturas (um modal pode abrir de
// dentro de outro); a calha da barra de rolagem já é reservada no CSS (`scrollbar-gutter: stable`).
//
// Desenhado no <body> por portal, não onde o componente está: o botão que abre um modal costuma morar no cabeçalho da
// página ou num cartão, e o modal herdaria as regras deles (`.page-head p` mudava cor e tamanho de todo parágrafo do
// modal) e, dentro de um <form>, viraria parte dele (Enter num campo do modal enviava o formulário de fora). Contexto e
// eventos do React seguem a árvore do React, então nada muda para quem usa.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Pilha dos diálogos abertos. O aviso leve (toast) é desenhado DENTRO do que está no topo (`resultado.tsx`): fora dele,
// o aviso fica atrás do fundo do modal (o modal mora no top layer) e inerte para leitor de tela.
const pilha: HTMLDialogElement[] = [];
const ouvintes = new Set<() => void>();
function mudouAPilha() {
  for (const ouvinte of ouvintes) ouvinte();
}
export function assinarDialogos(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}
export function dialogoDoTopo(): HTMLDialogElement | null {
  return pilha.at(-1) ?? null;
}

const semAssinatura = () => () => {};

let travas = 0;
function travar() {
  travas += 1;
  document.body.classList.add('is-locked');
}
function destravar() {
  travas = Math.max(0, travas - 1);
  if (!travas) document.body.classList.remove('is-locked');
}

export function Dialogo({
  aberto,
  aoFechar,
  classe = 'dlg',
  rotuloId,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  classe?: string;
  rotuloId?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // No servidor não há <body> para o portal: o modal (fechado) só nasce no cliente, depois da hidratação.
  const noCliente = useSyncExternalStore(semAssinatura, () => true, () => false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      d.showModal();
      travar();
      pilha.push(d);
      mudouAPilha();
      return () => {
        if (d.open) d.close();
        destravar();
        pilha.splice(pilha.indexOf(d), 1);
        mudouAPilha();
      };
    }
  }, [aberto, noCliente]);

  if (!noCliente) return null;
  return createPortal(
    <dialog
      ref={ref}
      className={classe}
      aria-labelledby={rotuloId}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}
