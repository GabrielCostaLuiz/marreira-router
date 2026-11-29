import { CabecalhoDaPagina, Cartao } from '@/components/pecas';
import { CorpoDaTroca, LinkDaTroca, TrocaNaUrl } from '@/components/troca-na-url';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { filtrosDaAuditoria } from '@/server/painel/auditoria';
import { dadosDasConfiguracoes } from '@/server/painel/configuracoes';
import { dadosDaEquipe, PAPEIS_DA_EQUIPE } from '@/server/painel/equipe';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import pacote from '../../../../package.json';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { textosDosPapeis } from '@/i18n/papeis';
import { formatoDoPedido, textosDe } from '@/i18n/servidor';
import { RegistroDeAuditoria } from './auditoria';
import { BotaoConvidar, TabelaDaEquipe } from './equipe';
import { ImportarDo9router } from './importar';
import { FormularioGeral, FormularioPadroes } from './formularios';
import { ABAS, type Aba } from './abas';
import { esqueletosDasAbas } from './esqueletos';
import { PapeisDaEquipe } from './papeis';
import { tituloDaTela } from '../titulo';

export const generateMetadata = tituloDaTela('settings');


type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Configuracoes({ searchParams }: Props) {
  const [cabecalhos, t, papeis, formato] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDasConfiguracoes), textosDe(textosDosPapeis), formatoDoPedido()]);
  const usuario = await exigirPermissao('configuracoes.editar');
  const veEquipe = pode(usuario.papel, 'equipe.gerenciar');
  const veImportar = pode(usuario.papel, 'roteamento.editar');
  const abas = ABAS.filter((a) => (a !== 'equipe' || veEquipe) && (a !== 'importar' || veImportar));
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
        <nav className="tabs" aria-label={t.abas.rotulo}>
          {abas.map((a) => (
            <LinkDaTroca key={a} alvo={a} className="tab" href={a === 'geral' ? '/configuracoes' : `/configuracoes?aba=${a}`}>
              {t.abas.nomes[a]}
            </LinkDaTroca>
          ))}
        </nav>
        <CorpoDaTroca esqueletos={esqueletosDasAbas(t)}>
          {aba === 'geral' ? <FormularioGeral geral={dados.geral} fusos={dados.fusos} /> : null}
          {aba === 'padroes' ? <FormularioPadroes padroes={dados.padroes} /> : null}
          {aba === 'equipe' && equipe ? (
            <Cartao titulo={t.equipe.titulo} descricao={t.equipe.texto} acoes={<BotaoConvidar papeis={papeis} podeConvidar={[...PAPEIS_DA_EQUIPE]} />} corpo="colado">
              <TabelaDaEquipe equipe={equipe} papeis={papeis} podeConvidar={[...PAPEIS_DA_EQUIPE]} agora={agoraDaRequisicao()} />
            </Cartao>
          ) : null}
          {aba === 'equipe' ? (
            <PapeisDaEquipe />
          ) : null}
          {aba === 'auditoria' ? <RegistroDeAuditoria filtros={filtrosDaAuditoria(params)} fuso={dados.geral.fuso} /> : null}
          {aba === 'importar' ? <ImportarDo9router podeCriarChave={pode(usuario.papel, 'chaves.gerenciar')} /> : null}
          {aba === 'sobre' ? (
            <Cartao titulo={t.sobre.titulo}>
              <dl className="kv">
                <dt>{t.sobre.versao}</dt>
                <dd>Marreira Router {pacote.version}</dd>
                <dt>{t.sobre.noAr}</dt>
                <dd title={new Date(agora - noAr).toISOString()}>{formato.duracao(noAr)}</dd>
                <dt>{t.sobre.dados}</dt>
                <dd>{t.sobre.dadosTexto(dados.postgres)}</dd>
                <dt>{t.sobre.telemetria}</dt>
                <dd>{t.sobre.telemetriaTexto}</dd>
              </dl>
            </Cartao>
          ) : null}
        </CorpoDaTroca>
      </TrocaNaUrl>
    </div>
  );
}
