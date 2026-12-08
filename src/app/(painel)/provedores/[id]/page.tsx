import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icone } from '@/components/icone';
import { Selo, Vazio } from '@/components/pecas';
import { seloDoProvedor } from '@/lib/selos';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { detalheDoProvedor } from '@/server/painel/provedores';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { periodoDaUrl } from '@/lib/periodos';
import { textosComuns } from '@/i18n/comum';
import { textosDosProvedores } from '@/i18n/provedores';
import { rico } from '@/i18n/rico';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { textosDoUpstream } from '@/i18n/upstream';
import { UPSTREAM_CLAUDE, UPSTREAM_CODEX, UPSTREAM_ELEVENLABS } from '@/upstream';
import { BotaoAdicionarConta } from '../conectar';
import { AjustesDoProvedor } from './ajustes';
import { TabelaDeContas } from './contas';
import { CartaoDeEstatisticas } from './estatisticas';
import { CartaoDeVozes } from './vozes';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ id }, t] = await Promise.all([params, textosDe(textosDosProvedores)]);
  return { title: t.detalhe.titulo(decodeURIComponent(id)) };
}

export default async function DetalheDoProvedor({ params, searchParams }: Props) {
  const [t, c, upstream, { plural }, { TIPO_DE_PROVEDOR }] = await Promise.all([textosDe(textosDosProvedores), textosDe(textosComuns), textosDe(textosDoUpstream), formatoDoPedido(), rotulosDoPedido()]);
  const usuario = await exigirPermissao('painel.ver');
  const { id } = await params;
  const agora = agoraDaRequisicao();
  const periodo = periodoDaUrl((await searchParams).periodo);
  const p = await detalheDoProvedor(decodeURIComponent(id), agora);
  if (!p) notFound();
  const permissoes = { editar: pode(usuario.papel, 'roteamento.editar'), operar: pode(usuario.papel, 'contas.operar') };
  // Credencial trocável pelo painel: a chave (ou o endereço do servidor local). OAuth e cookie só pela importação.
  const metodo = p.metodos.find((m) => m === 'chave' || m === 'servidor-local') ?? null;
  const login = p.metodos.includes('oauth') ? { upstreamId: p.upstreamId, nome: p.nome } : null;
  const reset = p.upstreamId === UPSTREAM_CODEX ? 'codex' : p.upstreamId === UPSTREAM_CLAUDE ? 'claude' : null;
  const alvo = { modo: 'provedor' as const, provedorId: p.id, upstreamId: p.upstreamId, nome: p.nome, prefixo: p.id, tipo: p.tipo, metodos: p.metodos, aviso: p.aviso, cor: p.cor };

  return (
    <div className="stack-6">
      <header className="page-head">
        <div className="row">
          <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome, cor: p.cor })} tamanho="lg" />
          <div className="page-head__text">
            <span className="eyebrow t-label">
              {TIPO_DE_PROVEDOR[p.tipo]?.rotulo ?? p.tipo} · {t.detalhe.prefixo(p.id)}
            </span>
            <h1>{p.nome}</h1>
            <p>
              {rico(t.detalhe.comoChamar(p.id))}
              {p.baseUrl ? (
                <>
                  {' '}
                  {t.detalhe.endereco}: <code>{p.baseUrl}</code>.
                </>
              ) : null}
            </p>
            {p.servicos.length ? <p>{t.detalhe.servicos(p.servicos.map((s) => upstream.servico[s]).join(', '))}</p> : null}
          </div>
        </div>
        <div className="page-head__actions">
          <Link className="btn" href="/provedores">
            <Icone nome="chevron-left" />
            {t.detalhe.voltar}
          </Link>
          {permissoes.editar ? <BotaoAdicionarConta alvo={alvo} pendente={p.pendente} /> : null}
        </div>
      </header>

      {p.aviso ? (
        <div className="callout callout--caution">
          <Icone nome="alert" />
          <div className="callout__body">
            <strong>{p.tipo === 'oauth' ? t.detalhe.avisoDaAssinatura : t.detalhe.atencao}</strong>
            <span>{upstream.avisos[p.aviso]}</span>
          </div>
        </div>
      ) : null}
      {p.pendente && permissoes.editar ? (
        <div className="callout">
          <Icone nome="info" />
          <div className="callout__body">
            <span>{upstream.pendencias[p.pendente]}</span>
          </div>
        </div>
      ) : null}

      <section className="card">
        <div className="card__head">
          <div className="card__title">
            <h2>{t.detalhe.contas.titulo}</h2>
            <p>{t.detalhe.contas.resumo(plural(p.contas.length, ...c.plural.conta))}</p>
          </div>
        </div>
        {p.contas.length ? (
          <div className="card__body card__body--flush table-wrap">
            <TabelaDeContas contas={p.contas} prefixo={p.id} ponderada={p.estrategia === 'weighted'} cobraPorUso={p.tipo === 'apikey'} metodo={metodo} login={login} reset={reset} permissoes={permissoes} agora={agora} />
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="plug" titulo={t.detalhe.contas.vazioTitulo} texto={t.detalhe.contas.vazioTexto} />
          </div>
        )}
      </section>

      <CartaoDeEstatisticas id={p.id} nome={p.nome} cobraPorUso={p.tipo === 'apikey'} contas={p.contas.map((c) => ({ id: c.id, alias: c.alias }))} periodo={periodo} agora={agora} />

      {p.upstreamId === UPSTREAM_ELEVENLABS && p.contas.length && permissoes.operar ? (
        <CartaoDeVozes provedorId={p.id} contas={p.contas.map((c) => ({ id: c.id, ref: `${p.id}@${c.alias}`, status: c.status }))} podeEditar={permissoes.editar} />
      ) : null}

      <AjustesDoProvedor provedor={p} podeEditar={permissoes.editar} />
    </div>
  );
}
