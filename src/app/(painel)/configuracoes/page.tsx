import type { Metadata } from 'next';
import Link from 'next/link';
import { CabecalhoDaPagina, Cartao } from '@/components/pecas';
import { duracao } from '@/lib/formato';
import { PAPEIS, pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { filtrosDaAuditoria } from '@/server/painel/auditoria';
import { dadosDasConfiguracoes } from '@/server/painel/configuracoes';
import { dadosDaEquipe, PAPEIS_DA_EQUIPE } from '@/server/painel/equipe';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import pacote from '../../../../package.json';
import { RegistroDeAuditoria } from './auditoria';
import { BotaoConvidar, TabelaDaEquipe } from './equipe';
import { ImportarDo9router } from './importar';
import { FormularioGeral, FormularioPadroes } from './formularios';

export const metadata: Metadata = { title: 'Configurações' };

const ABAS = { geral: 'Geral', padroes: 'Padrões de roteamento', equipe: 'Equipe', importar: 'Importar', auditoria: 'Auditoria', sobre: 'Sobre' } as const;
type Aba = keyof typeof ABAS;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Configuracoes({ searchParams }: Props) {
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
      <CabecalhoDaPagina sobretitulo="Sistema" titulo="Configurações" descricao="Padrões da instância, retenção, trava do login, equipe, importação, auditoria e versão." />
      <nav className="tabs" aria-label="Seções das configurações">
        {abas.map((a) => (
          <Link key={a} className="tab" href={a === 'geral' ? '/configuracoes' : `/configuracoes?aba=${a}`} aria-current={aba === a ? 'page' : undefined}>
            {ABAS[a]}
          </Link>
        ))}
      </nav>
      {aba === 'geral' ? <FormularioGeral geral={dados.geral} fusos={dados.fusos} /> : null}
      {aba === 'padroes' ? <FormularioPadroes padroes={dados.padroes} /> : null}
      {aba === 'equipe' && equipe ? (
        <Cartao titulo="Equipe" descricao="Quem entra no painel e o que pode fazer." acoes={<BotaoConvidar papeis={PAPEIS} podeConvidar={[...PAPEIS_DA_EQUIPE]} />} corpo="colado">
          <TabelaDaEquipe equipe={equipe} papeis={PAPEIS} podeConvidar={[...PAPEIS_DA_EQUIPE]} agora={agoraDaRequisicao()} />
        </Cartao>
      ) : null}
      {aba === 'equipe' ? (
        <div className="grid-2">
          {Object.values(PAPEIS).map((p) => (
            <div key={p.rotulo} className="kind-card">
              <span className="t-label">{p.rotulo}</span>
              <p>{p.descricao}</p>
            </div>
          ))}
        </div>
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
    </div>
  );
}
