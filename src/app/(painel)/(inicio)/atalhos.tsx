// Atalhos da Visão geral: fixos (não dependem do banco), por isso o esqueleto da tela mostra os de verdade.
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Icone, type NomeDoIcone } from '@/components/icone';
import { textosDoInicio } from '@/i18n/inicio';
import { textosDe } from '@/i18n/servidor';

/** `id` é a chave do texto em `atalhos` do dicionário (título e descrição). */
const ATALHOS: { href: string; icone: NomeDoIcone; id: 'conectar' | 'chave' | 'combo' | 'rota'; cor?: string }[] = [
  { href: '/provedores', icone: 'plug', id: 'conectar' },
  { href: '/chaves/nova', icone: 'key', id: 'chave', cor: 'var(--info)' },
  { href: '/combos/novo', icone: 'workflow', id: 'combo', cor: 'var(--hold)' },
  { href: '/simulador', icone: 'flask', id: 'rota', cor: 'var(--go)' },
];

export async function Atalhos() {
  const t = (await textosDe(textosDoInicio)).atalhos;
  return (
    <aside className="stack">
      <div className="section-head">
        <h2>{t.titulo}</h2>
      </div>
      <div className="shortcuts">
        {ATALHOS.map((x) => (
          <Link key={x.href} className="shortcut" href={x.href}>
            <span className="shortcut__icon" style={x.cor ? ({ ['--c' as string]: x.cor } as CSSProperties) : undefined}>
              <Icone nome={x.icone} />
            </span>
            <span className="grow">
              <strong>{t[x.id].titulo}</strong>
              <span>{t[x.id].texto}</span>
            </span>
          </Link>
        ))}
      </div>
    </aside>
  );
}
