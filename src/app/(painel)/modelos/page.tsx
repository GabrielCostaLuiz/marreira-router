import type { Metadata } from 'next';
import Link from 'next/link';
import { CabecalhoDaPagina } from '@/components/pecas';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDosModelosVirtuais, listarCatalogo } from '@/server/painel/modelos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { TabelaDoCatalogo } from './catalogo';
import { BotaoNovoVirtual, ListaDeVirtuais } from './virtuais';

export const metadata: Metadata = { title: 'Modelos' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Modelos({ searchParams }: Props) {
  const usuario = await exigirPermissao('painel.ver');
  const aba = (await searchParams).aba === 'virtuais' ? 'virtuais' : 'catalogo';
  const [catalogo, virtuais] = await Promise.all([listarCatalogo(agoraDaRequisicao()), dadosDosModelosVirtuais()]);
  const podeEditar = pode(usuario.papel, 'roteamento.editar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Roteamento"
        titulo="Modelos"
        descricao="Cada modelo tem um nome só, mesmo quando vários provedores o servem. O roteador escolhe por onde ele sai; o preço de referência alimenta o custo e o equivalente de cada requisição."
        acoes={podeEditar && aba === 'virtuais' ? <BotaoNovoVirtual opcoes={virtuais.opcoes} /> : null}
      />
      <nav className="tabs" aria-label="Seções de modelos">
        <Link className="tab" href="/modelos" aria-current={aba === 'catalogo' ? 'page' : undefined}>
          Catálogo <span className="badge">{catalogo.modelos.length}</span>
        </Link>
        <Link className="tab" href="/modelos?aba=virtuais" aria-current={aba === 'virtuais' ? 'page' : undefined}>
          Modelos virtuais <span className="badge">{virtuais.virtuais.length}</span>
        </Link>
      </nav>
      {aba === 'catalogo' ? <TabelaDoCatalogo modelos={catalogo.modelos} semPreco={catalogo.semPreco} podeEditar={podeEditar} /> : <ListaDeVirtuais virtuais={virtuais.virtuais} opcoes={virtuais.opcoes} podeEditar={podeEditar} />}
    </div>
  );
}
