'use client';
// A troca de idioma das telas de entrada. No painel ela mora no menu da conta e na paleta (Ctrl+K), em `casca.tsx`.
// Cada idioma aparece com o próprio nome e o `lang` dele: é assim que quem não lê o idioma atual acha o seu.
import { useIdioma, useTextos, useTrocarIdioma } from '@/i18n/cliente';
import { textosGerais } from '@/i18n/geral';
import { IDIOMAS, NOME_DO_IDIOMA } from '@/i18n/idioma';

export function TrocaDeIdioma() {
  const idioma = useIdioma();
  const trocar = useTrocarIdioma();
  const t = useTextos(textosGerais);
  return (
    <div className="seg" role="group" aria-label={t.idioma}>
      {IDIOMAS.map((i) => (
        <button key={i} type="button" lang={i} aria-pressed={i === idioma} onClick={() => (i === idioma ? undefined : trocar(i))}>
          {NOME_DO_IDIOMA[i]}
        </button>
      ))}
    </div>
  );
}
