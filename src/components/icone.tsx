// Ícone do protótipo (traço 2px, 24×24) e a marca do Marreira Router. Os traços são constantes do código (nunca dado
// de usuário), por isso o SVG interno entra direto.
import { TRACOS, type NomeDoIcone } from './icones-tracos';

export function Icone({ nome, classe }: { nome: NomeDoIcone; classe?: string }) {
  return (
    <svg
      className={classe ? `ico ${classe}` : 'ico'}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: TRACOS[nome] ?? TRACOS.info }}
    />
  );
}

/** Um trilho que se divide em dois, com a estação na chave de desvio. */
export function Marca({ classe = 'brand-mark' }: { classe?: string }) {
  return (
    <svg className={classe} viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 16h8c4.5 0 6.5-8 11.5-8H29" stroke="currentColor" strokeWidth="2.8" />
      <path d="M11 16c4.5 0 6.5 8 11.5 8H29" stroke="var(--track)" strokeWidth="2.8" />
      <circle cx="11" cy="16" r="3.6" fill="currentColor" />
      <circle cx="29" cy="8" r="1.6" fill="currentColor" />
    </svg>
  );
}

export type { NomeDoIcone };
