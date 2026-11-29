// Moldura das Integrações sem dado nenhum (os cartões saem da lista fixa FERRAMENTAS): a página põe o botão que abre o
// perfil; o esqueleto da tela, um osso no lugar dele. Assim os dois desenham exatamente o mesmo cartão. Este módulo é
// usado por componente de servidor e de cliente (`perfil.tsx`), então não lê o idioma: quem chama entrega o texto pronto.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icone } from '@/components/icone';
import { FERRAMENTAS, type Ferramenta } from '@/lib/perfis';

/** O atalho do cabeçalho para a skill pública (`/skill`): o texto que ensina um agente de IA a usar o roteador. */
export function LinkDaSkill({ texto }: { texto: string }) {
  return (
    <Link className="btn btn--ghost" href="/skill" target="_blank" rel="noopener">
      <Icone nome="file" />
      {texto}
    </Link>
  );
}

/** `descricao` é a linha do corpo do cartão, já escolhida pelo tipo da ferramenta (`t.moldura[f.tipo]`). */
export function MolduraDaFerramenta({ ferramenta: f, descricao, acao, children }: { ferramenta: Ferramenta; descricao: string; acao: ReactNode; children?: ReactNode }) {
  return (
    <article className="card tool-card">
      <div className="card__head">
        <span className="mono-badge mono-badge--lg" style={{ ['--h' as string]: f.cor }} aria-hidden="true">
          {f.sigla}
        </span>
        <div className="card__title">
          <h3>{f.nome}</h3>
          <p>{f.formato}</p>
        </div>
      </div>
      <div className="card__body">
        <span className="t-sm t-muted">{descricao}</span>
      </div>
      <div className="card__foot card__foot--actions">{acao}</div>
      {children}
    </article>
  );
}

/** As duas seções da tela (terminal e editores), com o cartão que a página ou o esqueleto desenhar. `titulos` vem do dicionário. */
export function GruposDeFerramentas({ titulos, cartao }: { titulos: { terminal: string; editores: string }; cartao: (f: Ferramenta) => ReactNode }) {
  const grupos = [
    { id: 't-perfis', titulo: titulos.terminal, itens: FERRAMENTAS.filter((f) => f.tipo === 'perfil') },
    { id: 't-colar', titulo: titulos.editores, itens: FERRAMENTAS.filter((f) => f.tipo === 'colar') },
  ];
  return (
    <>
      {grupos.map((g) => (
        <section key={g.id} className="stack-3" aria-labelledby={g.id}>
          <div className="section-head">
            <h2 id={g.id}>{g.titulo}</h2>
          </div>
          <div className="grid-auto">{g.itens.map((f) => cartao(f))}</div>
        </section>
      ))}
    </>
  );
}
