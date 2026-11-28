import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icone } from '@/components/icone';
import { Selo, Vazio } from '@/components/pecas';
import { plural } from '@/lib/formato';
import { TIPO_DE_PROVEDOR } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { detalheDoProvedor } from '@/server/painel/provedores';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { UPSTREAM_ELEVENLABS } from '@/upstream';
import { BotaoAdicionarConta } from '../conectar';
import { AjustesDoProvedor } from './ajustes';
import { TabelaDeContas } from './contas';
import { CartaoDeVozes } from './vozes';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Provedor ${decodeURIComponent(id)}` };
}

export default async function DetalheDoProvedor({ params }: Props) {
  const usuario = await exigirPermissao('painel.ver');
  const { id } = await params;
  const agora = agoraDaRequisicao();
  const p = await detalheDoProvedor(decodeURIComponent(id), agora);
  if (!p) notFound();
  const permissoes = { editar: pode(usuario.papel, 'roteamento.editar'), operar: pode(usuario.papel, 'contas.operar') };
  // Credencial trocável pelo painel: a chave (ou o endereço do servidor local). OAuth e cookie só pela importação.
  const metodo = p.metodos.find((m) => m === 'chave' || m === 'servidor-local') ?? null;
  const login = p.metodos.includes('oauth') ? { upstreamId: p.upstreamId, nome: p.nome } : null;
  const alvo = { modo: 'provedor' as const, provedorId: p.id, upstreamId: p.upstreamId, nome: p.nome, prefixo: p.id, tipo: p.tipo, metodos: p.metodos, aviso: p.aviso, cor: p.cor };

  return (
    <div className="stack-6">
      <header className="page-head">
        <div className="row">
          <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome, cor: p.cor })} tamanho="lg" />
          <div className="page-head__text">
            <span className="eyebrow t-label">
              {TIPO_DE_PROVEDOR[p.tipo]?.rotulo ?? p.tipo} · prefixo {p.id}/
            </span>
            <h1>{p.nome}</h1>
            <p>
              Chame <code>{p.id}/&lt;modelo&gt;</code> para a estratégia escolher, ou <code>{p.id}/&lt;modelo&gt;@&lt;apelido&gt;</code> para fixar uma conta, se a chave permitir.
              {p.baseUrl ? (
                <>
                  {' '}
                  Endereço: <code>{p.baseUrl}</code>.
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className="page-head__actions">
          <Link className="btn" href="/provedores">
            <Icone nome="chevron-left" />
            Provedores
          </Link>
          {permissoes.editar ? <BotaoAdicionarConta alvo={alvo} pendente={p.pendente} /> : null}
        </div>
      </header>

      {p.aviso ? (
        <div className="callout callout--caution">
          <Icone nome="alert" />
          <div className="callout__body">
            <strong>{p.tipo === 'oauth' ? 'Assinatura fora do app oficial' : 'Atenção'}</strong>
            <span>{p.aviso}</span>
          </div>
        </div>
      ) : null}
      {p.pendente && permissoes.editar ? (
        <div className="callout">
          <Icone nome="info" />
          <div className="callout__body">
            <span>{p.pendente}</span>
          </div>
        </div>
      ) : null}

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>Contas</h2>
            <p>{plural(p.contas.length, 'conta', 'contas')}. A prioridade vale para a estratégia Prioridade e como desempate nas outras.</p>
          </div>
        </div>
        {p.contas.length ? (
          <div className="card__body card__body--flush table-wrap">
            <TabelaDeContas contas={p.contas} prefixo={p.id} ponderada={p.estrategia === 'weighted'} cobraPorUso={p.tipo === 'apikey'} metodo={metodo} login={login} permissoes={permissoes} agora={agora} />
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="plug" titulo="Nenhuma conta" texto="Sem conta, o provedor não atende. Adicione a primeira para ele entrar na rota." />
          </div>
        )}
      </section>

      {p.upstreamId === UPSTREAM_ELEVENLABS && p.contas.length && permissoes.operar ? (
        <CartaoDeVozes provedorId={p.id} contas={p.contas.map((c) => ({ id: c.id, ref: `${p.id}@${c.alias}`, status: c.status }))} podeEditar={permissoes.editar} />
      ) : null}

      <AjustesDoProvedor provedor={p} podeEditar={permissoes.editar} />
    </div>
  );
}
