import type { Metadata } from 'next';
import Link from 'next/link';
import { CabecalhoDaPagina, Cartao } from '@/components/pecas';
import { duracao } from '@/lib/formato';
import { exigirPermissao } from '@/server/auth/sessao';
import { dadosDasConfiguracoes } from '@/server/painel/configuracoes';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import pacote from '../../../../package.json';
import { FormularioGeral, FormularioPadroes } from './formularios';

export const metadata: Metadata = { title: 'Configurações' };

const ABAS = { geral: 'Geral', padroes: 'Padrões de roteamento', sobre: 'Sobre' } as const;
type Aba = keyof typeof ABAS;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Configuracoes({ searchParams }: Props) {
  await exigirPermissao('configuracoes.editar');
  const pedida = (await searchParams).aba;
  const aba: Aba = typeof pedida === 'string' && pedida in ABAS ? (pedida as Aba) : 'geral';
  const dados = await dadosDasConfiguracoes();
  const noAr = process.uptime() * 1000;
  const agora = agoraDaRequisicao();

  return (
    <div className="stack-6">
      <CabecalhoDaPagina sobretitulo="Sistema" titulo="Configurações" descricao="Padrões da instância, retenção, trava do login e versão." />
      <nav className="tabs" aria-label="Seções das configurações">
        {(Object.keys(ABAS) as Aba[]).map((a) => (
          <Link key={a} className="tab" href={a === 'geral' ? '/configuracoes' : `/configuracoes?aba=${a}`} aria-current={aba === a ? 'page' : undefined}>
            {ABAS[a]}
          </Link>
        ))}
      </nav>
      {aba === 'geral' ? <FormularioGeral geral={dados.geral} fusos={dados.fusos} /> : null}
      {aba === 'padroes' ? <FormularioPadroes padroes={dados.padroes} /> : null}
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
