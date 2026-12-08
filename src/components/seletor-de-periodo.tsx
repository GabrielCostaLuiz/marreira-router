// Os botões de período (1 h · 24 h · 7 dias · 30 dias · 90 dias · Tudo) de toda tela que mostra estatística. Vive dentro de
// um `TrocaNaUrl` que tem o período como `ativo` (ver `troca-na-url.tsx`): o botão acende no clique e o corpo vira o esqueleto
// do destino enquanto o servidor recalcula. O texto vem de quem chama (`textosDasEstatisticas`), no idioma de quem olha.
import type { TextosDasEstatisticas } from '@/i18n/pt/estatisticas';
import { PERIODOS, urlDoPeriodo } from '@/lib/periodos';
import { LinkDaTroca } from './troca-na-url';

/** `base` é o caminho da própria tela ("/", "/provedores/gcli"); o padrão (24 h) fica sem `?periodo=`. */
export function SeletorDePeriodo({ base, textos }: { base: string; textos: TextosDasEstatisticas }) {
  return (
    <nav className="seg" aria-label={textos.periodoRotulo}>
      {PERIODOS.map((p) => (
        <LinkDaTroca key={p} alvo={p} href={urlDoPeriodo(base, p)}>
          {textos.periodos[p].rotulo}
        </LinkDaTroca>
      ))}
    </nav>
  );
}
