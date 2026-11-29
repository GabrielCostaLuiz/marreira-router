import { CabecalhoDaPagina, Cartao } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { duracao } from '@/lib/formato';
import { PAPEIS, pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { filtrosDaAuditoria } from '@/server/painel/auditoria';
import { dadosDasConfiguracoes } from '@/server/painel/configuracoes';
import { dadosDaEquipe, PAPEIS_DA_EQUIPE } from '@/server/painel/equipe';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import pacote from '../../../../package.json';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDe } from '@/i18n/servidor';
import { RegistroDeAuditoria } from './auditoria';
import { BotaoConvidar, TabelaDaEquipe } from './equipe';
import { ImportarDo9router } from './importar';
import { FormularioGeral, FormularioPadroes } from './formularios';
import { ABAS, type Aba } from './abas';
import { ESQUELETOS_DAS_ABAS } from './esqueletos';
import { PapeisDaEquipe } from './papeis';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('settings');


type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Configuracoes({ searchParams }: Props) {
  const cabecalhos = await textosDe(textosDosCabecalhos);
  const usuario = await exigirPermissao('configuracoes.editar');
  const veEquipe = pode(usuario.papel, 'equipe.gerenciar');
  const veImportar = pode(usuario.papel, 'roteamento.editar');
  const abas = (Object.keys(ABAS) as Aba[]).filter((a) => (a !== 'equipe' || veEquipe) && (a !== 'importar' || veImportar));
  const params = await searchParams;
  const pedida = params.aba;
  const aba: Aba = typeof pedida === 'string' && (abas as string[]).includes(pedida) ? (pedida as Aba) : 'geral';
  const [dados, equipe] = await Promise.all([dadosDasConfiguracoes(), aba === 'equipe' ? dadosDaEquipe(usuario.id, agoraDaRequisicao()) : null]);
  const noAr = process.uptime() * 1000;
  const agora = agoraDaRequisicao();

  return (
    <div className="stack-6">
      <CabecalhoDaPagina {...cabecalhos.configuracoes} />
      <TrocaNaUrl ativo={aba}>
        <nav className="tabs" aria-label="Seções das configurações">
          {abas.map((a) => (
            <LinkDaTroca key={a} alvo={a} className="tab" href={a === 'geral' ? '/configuracoes' : `/configuracoes?aba=${a}`}>
              {ABAS[a]}
            </LinkDaTroca>
          ))}
        </nav>
        <CorpoDaTroca esqueletos={ESQUELETOS_DAS_ABAS}>
          {aba === 'geral' ? <FormularioGeral geral={dados.geral} fusos={dados.fusos} /> : null}
          {aba === 'padroes' ? <FormularioPadroes padroes={dados.padroes} /> : null}
          {aba === 'equipe' && equipe ? (
            <Cartao titulo="Equipe" descricao="Quem entra no painel e o que pode fazer." acoes={<BotaoConvidar papeis={PAPEIS} podeConvidar={[...PAPEIS_DA_EQUIPE]} />} corpo="colado">
              <TabelaDaEquipe equipe={equipe} papeis={PAPEIS} podeConvidar={[...PAPEIS_DA_EQUIPE]} agora={agoraDaRequisicao()} />
            </Cartao>
          ) : null}
          {aba === 'equipe' ? (
            <PapeisDaEquipe />
          ) : null}
          {aba === 'auditoria' ? <RegistroDeAuditoria filtros={filtrosDaAuditoria(params)} fuso={dados.geral.fuso} /> : null}
          {aba === 'importar' ? <ImportarDo9router podeCriarChave={pode(usuario.papel, 'chaves.gerenciar')} /> : null}
          {aba === 'sobre' ? (
            <Cartao titulo="Sobre esta instância">
              <dl className="kv">
                <dt>Versão</dt>
                <dd>Marreira Router {pacote.version}</dd>
                <dt>No ar há</dt>
                <dd title={new Date(agora - noAr).toISOString()}>{duracao(noAr)}</dd>
                <dt>Dados</dt>
                <dd>Postgres {dados.postgres}; credenciais das contas cifradas com AES-256-GCM pela chave-mestra do ambiente</dd>
                <dt>Telemetria</dt>
                <dd>Nenhuma. O que sai desta máquina são as chamadas aos provedores que você conectou.</dd>
              </dl>
            </Cartao>
          ) : null}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
