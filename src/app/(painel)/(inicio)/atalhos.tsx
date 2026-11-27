// Atalhos da Visão geral: fixos (não dependem do banco), por isso o esqueleto da tela mostra os de verdade.
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Icone, type NomeDoIcone } from '@/components/icone';

const ATALHOS: { href: string; icone: NomeDoIcone; titulo: string; texto: string; cor?: string }[] = [
  { href: '/provedores', icone: 'plug', titulo: 'Conectar uma conta', texto: 'Login da assinatura, chave de API ou servidor local' },
  { href: '/chaves/nova', icone: 'key', titulo: 'Criar uma chave', texto: 'Escolha quais contas ela usa', cor: 'var(--info)' },
  { href: '/combos/novo', icone: 'workflow', titulo: 'Montar um combo', texto: 'Ordem de modelos e contas', cor: 'var(--hold)' },
  { href: '/simulador', icone: 'flask', titulo: 'Testar uma rota', texto: 'Veja por onde o pedido iria', cor: 'var(--go)' },
];

export function Atalhos() {
  return (
    <aside className="stack">
      <div className="section-head">
        <h2>Atalhos</h2>
      </div>
      <div className="shortcuts">
        {ATALHOS.map((x) => (
          <Link key={x.href} className="shortcut" href={x.href}>
            <span className="shortcut__icon" style={x.cor ? ({ ['--c' as string]: x.cor } as CSSProperties) : undefined}>
              <Icone nome={x.icone} />
            </span>
            <span className="grow">
              <strong>{x.titulo}</strong>
              <span>{x.texto}</span>
            </span>
          </Link>
        ))}
      </div>
    </aside>
  );
}
