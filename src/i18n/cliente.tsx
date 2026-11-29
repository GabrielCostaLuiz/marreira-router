'use client';
// O idioma no navegador. O servidor decide qual é (`idiomaDoPedido`) e entrega pelo `ProvedorDeIdioma`, no layout da
// raiz: a primeira pintura já sai no idioma certo, sem piscar e sem script antes da pintura (o mesmo caminho do tema).
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { formatoDe, type Formato } from '@/lib/formato';
import { rotulosDe, type Rotulos } from '@/lib/rotulos';
import { COOKIE_DO_IDIOMA, escolherIdioma, IDIOMA_PADRAO, idiomaValido, type Idioma, type Tabela } from './idioma';

const Contexto = createContext<Idioma>(IDIOMA_PADRAO);

export function ProvedorDeIdioma({ idioma, children }: { idioma: Idioma; children: ReactNode }) {
  return <Contexto.Provider value={idioma}>{children}</Contexto.Provider>;
}

export const useIdioma = (): Idioma => useContext(Contexto);

/** Os textos de uma área, no idioma da tela. Para componente de cliente. */
export function useTextos<T>(tabela: Tabela<T>): T {
  return tabela[useIdioma()];
}

/** Números, dinheiro, durações e datas no idioma da tela. */
export function useFormato(): Formato {
  return formatoDe(useIdioma());
}

/** Estratégia, portão, estado de conta e motivo no idioma da tela. */
export function useRotulos(): Rotulos {
  return rotulosDe(useIdioma());
}

/**
 * O idioma da página, lido do `<html lang>` que o servidor escreveu. Para código que roda em evento e não tem como
 * usar o hook (`tentar`, em `src/components/envio.ts`). Nunca durante a renderização: lá vale `useIdioma()`.
 */
export function idiomaDaPagina(): Idioma {
  const lang = typeof document === 'undefined' ? null : document.documentElement.lang;
  return idiomaValido(lang) ? lang : IDIOMA_PADRAO;
}

const semAssinatura = () => () => undefined;

function lerNoNavegador(): Idioma {
  const cookie = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${COOKIE_DO_IDIOMA}=`))
    ?.slice(COOKIE_DO_IDIOMA.length + 1);
  return escolherIdioma({ cookie, acceptLanguage: navigator.languages?.join(',') });
}

/**
 * O idioma lido direto do navegador (cookie, senão os idiomas dele), para o único lugar que fica FORA do provedor: o
 * `global-error.tsx`, que substitui o layout da raiz. No servidor e na hidratação vale o padrão.
 */
export function useIdiomaDoNavegador(): Idioma {
  return useSyncExternalStore(semAssinatura, lerNoNavegador, () => IDIOMA_PADRAO);
}

/** Grava a escolha (um ano, como o tema) e pede a tela de novo ao servidor, que a devolve no idioma novo. */
export function useTrocarIdioma(): (idioma: Idioma) => void {
  const roteador = useRouter();
  return useCallback(
    (idioma: Idioma) => {
      document.cookie = `${COOKIE_DO_IDIOMA}=${idioma}; path=/; max-age=31536000; samesite=lax`;
      roteador.refresh();
    },
    [roteador],
  );
}
