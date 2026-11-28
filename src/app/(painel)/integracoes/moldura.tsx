// Moldura das Integrações sem dado nenhum (os cartões saem da lista fixa FERRAMENTAS): a página põe o botão que abre o
// perfil; o esqueleto da tela, um osso no lugar dele. Assim os dois desenham exatamente o mesmo cartão.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icone } from '@/components/icone';
import { FERRAMENTAS, type Ferramenta } from '@/lib/perfis';

/** O atalho do cabeçalho para a skill pública (`/skill`): o texto que ensina um agente de IA a usar o roteador. */
export function LinkDaSkill() {
  return (
    <Link className="btn btn--ghost" href="/skill" target="_blank" rel="noopener">
      <Icone nome="file" />
      Skill para agentes de IA
    </Link>
  );
}

export function MolduraDaFerramenta({ ferramenta: f, acao, children }: { ferramenta: Ferramenta; acao: ReactNode; children?: ReactNode }) {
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
        <span className="t-sm t-muted">{f.tipo === 'perfil' ? 'Perfil isolado: pasta própria e um comando para abrir.' : 'Endereço, chave e modelo para colar na tela dela.'}</span>
      </div>
      <div className="card__foot card__foot--actions">{acao}</div>
      {children}
    </article>
  );
}

/** As duas seções da tela (terminal e editores), com o cartão que a página ou o esqueleto desenhar. */
export function GruposDeFerramentas({ cartao }: { cartao: (f: Ferramenta) => ReactNode }) {
  const grupos = [
    { id: 't-perfis', titulo: 'Ferramentas de terminal', itens: FERRAMENTAS.filter((f) => f.tipo === 'perfil') },
    { id: 't-colar', titulo: 'Editores e extensões', itens: FERRAMENTAS.filter((f) => f.tipo === 'colar') },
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
