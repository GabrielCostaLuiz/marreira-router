import type { Metadata } from 'next';
import { CabecalhoDaPagina } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDosModelosVirtuais, listarCatalogo } from '@/server/painel/modelos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { CABECALHOS } from '../cabecalhos';
import { BuscadorDeModelos } from '../provedores/buscador-de-modelos';
import { TabelaDoCatalogo } from './catalogo';
import { BotaoNovoVirtual, ListaDeVirtuais } from './virtuais';
import { ESQUELETOS_DE_MODELOS } from './esqueletos';

export const metadata: Metadata = { title: 'Modelos' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Modelos({ searchParams }: Props) {
  const usuario = await exigirPermissao('painel.ver');
  const aba = (await searchParams).aba === 'virtuais' ? 'virtuais' : 'catalogo';
  const [catalogo, virtuais] = await Promise.all([listarCatalogo(agoraDaRequisicao()), dadosDosModelosVirtuais()]);
  const podeEditar = pode(usuario.papel, 'roteamento.editar');
  const podeBuscar = pode(usuario.papel, 'contas.operar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...CABECALHOS.modelos}
        acoes={
          podeBuscar || (podeEditar && aba === 'virtuais') ? (
            <>
              {podeBuscar ? <BuscadorDeModelos escopo={{ tipo: 'todos' }} podeAcrescentar={podeEditar} rotulo="Buscar nos provedores" /> : null}
              {podeEditar && aba === 'virtuais' ? <BotaoNovoVirtual opcoes={virtuais.opcoes} /> : null}
            </>
          ) : null
        }
      />
      <TrocaNaUrl ativo={aba}>
        <nav className="tabs" aria-label="Seções de modelos">
          <LinkDaTroca alvo="catalogo" className="tab" href="/modelos">
            Catálogo <span className="badge">{catalogo.modelos.length}</span>
          </LinkDaTroca>
          <LinkDaTroca alvo="virtuais" className="tab" href="/modelos?aba=virtuais">
            Modelos virtuais <span className="badge">{virtuais.virtuais.length}</span>
          </LinkDaTroca>
        </nav>
        <CorpoDaTroca esqueletos={ESQUELETOS_DE_MODELOS}>
          {aba === 'catalogo' ? <TabelaDoCatalogo modelos={catalogo.modelos} semPreco={catalogo.semPreco} podeEditar={podeEditar} /> : <ListaDeVirtuais virtuais={virtuais.virtuais} opcoes={virtuais.opcoes} podeEditar={podeEditar} />}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
