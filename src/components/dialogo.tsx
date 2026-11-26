'use client';
// O único <dialog> do app: nativo, aberto por showModal() (top layer, foco preso, Esc, fundo inerte) e mantido
// montado para a animação de saída. O fundo para de rolar por um CONTADOR de aberturas (um modal pode abrir de
// dentro de outro); a calha da barra de rolagem já é reservada no CSS (`scrollbar-gutter: stable`).
import { useEffect, useRef, type ReactNode } from 'react';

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

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      d.showModal();
      travar();
      return () => {
        if (d.open) d.close();
        destravar();
      };
    }
  }, [aberto]);

  return (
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
    </dialog>
  );
}
