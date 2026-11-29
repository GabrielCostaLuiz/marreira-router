import { CabecalhoDaPagina } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDosModelosVirtuais, listarCatalogo } from '@/server/painel/modelos';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDosModelos } from '@/i18n/modelos';
import { textosDe } from '@/i18n/servidor';
import { BuscadorDeModelos } from '../provedores/buscador-de-modelos';
import { TabelaDoCatalogo } from './catalogo';
import { BotaoNovoVirtual, ListaDeVirtuais } from './virtuais';
import { esqueletosDeModelos } from './esqueletos';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('models');

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Modelos({ searchParams }: Props) {
  const [cabecalhos, t] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosModelos)]);
  const usuario = await exigirPermissao('painel.ver');
  const aba = (await searchParams).aba === 'virtuais' ? 'virtuais' : 'catalogo';
  const [catalogo, virtuais] = await Promise.all([listarCatalogo(agoraDaRequisicao()), dadosDosModelosVirtuais()]);
  const podeEditar = pode(usuario.papel, 'roteamento.editar');
  const podeBuscar = pode(usuario.papel, 'contas.operar');

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.modelos}
        acoes={
          podeBuscar || (podeEditar && aba === 'virtuais') ? (
            <>
              {podeBuscar ? <BuscadorDeModelos escopo={{ tipo: 'todos' }} podeAcrescentar={podeEditar} rotulo={t.buscar} /> : null}
              {podeEditar && aba === 'virtuais' ? <BotaoNovoVirtual opcoes={virtuais.opcoes} /> : null}
            </>
          ) : null
        }
      />
      <TrocaNaUrl ativo={aba}>
        <nav className="tabs" aria-label={t.abas.rotulo}>
          <LinkDaTroca alvo="catalogo" className="tab" href="/modelos">
            {t.abas.catalogo} <span className="badge">{catalogo.modelos.length}</span>
          </LinkDaTroca>
          <LinkDaTroca alvo="virtuais" className="tab" href="/modelos?aba=virtuais">
            {t.abas.virtuais} <span className="badge">{virtuais.virtuais.length}</span>
          </LinkDaTroca>
        </nav>
        <CorpoDaTroca esqueletos={esqueletosDeModelos(t)}>
          {aba === 'catalogo' ? <TabelaDoCatalogo modelos={catalogo.modelos} semPreco={catalogo.semPreco} podeEditar={podeEditar} /> : <ListaDeVirtuais virtuais={virtuais.virtuais} opcoes={virtuais.opcoes} podeEditar={podeEditar} />}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
