'use client';
import { COOKIE_DO_TEMA, temaValido, type Tema } from '@/lib/tema';

export function temaAtual(): Tema {
  return temaValido(document.documentElement.getAttribute('data-theme'));
}

export function aplicarTema(tema: Tema): void {
  document.documentElement.setAttribute('data-theme', tema);
  document.cookie = `${COOKIE_DO_TEMA}=${tema}; path=/; max-age=31536000; samesite=lax`;
}
