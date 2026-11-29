// Texto do dicionário com um trecho de código ou em destaque. O dicionário guarda só texto (é puro: o motor também o
// lê), então o trecho vai marcado: `assim` vira <code> e **assim** vira <strong>. Sem marca, devolve o próprio texto.
import type { ReactNode } from 'react';

const MARCA = /(`[^`]+`|\*\*[^*]+\*\*)/;

export function rico(texto: string): ReactNode {
  if (!MARCA.test(texto)) return texto;
  return texto.split(MARCA).map((parte, i) => {
    if (parte.startsWith('`') && parte.endsWith('`') && parte.length > 2) return <code key={i}>{parte.slice(1, -1)}</code>;
    if (parte.startsWith('**') && parte.endsWith('**') && parte.length > 4) return <strong key={i}>{parte.slice(2, -2)}</strong>;
    return parte;
  });
}
