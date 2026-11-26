import type { Metadata } from 'next';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Lampada, Leitura, Leituras, Medidor, Selo, Vazio } from '@/components/pecas';
import { daqui, num, tokens } from '@/lib/formato';
import { ESTADO_DA_CONTA, ESTRATEGIA, TIPO_DE_PROVEDOR } from '@/lib/rotulos';
import { seloDoProvedor } from '@/lib/selos';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { catalogoParaConectar, listarProvedores, type ResumoDoProvedor } from '@/server/painel/provedores';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { BotaoConectar } from './conectar';

export const metadata: Metadata = { title: 'Provedores e contas' };

function CartaoDoProvedor({ p, agora }: { p: ResumoDoProvedor; agora: number }) {
  const requisicoes = p.contas.reduce((n, c) => n + c.requisicoes, 0);
  const usados = p.contas.reduce((n, c) => n + c.tokens, 0);
  const comCota = p.contas.filter((c) => c.cotas.length).slice(0, 3);
  return (
    <Link className="card card--interactive prov-card" href={`/provedores/${p.id}`}>
      <div className="card__head">
        <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome, cor: p.cor })} tamanho="lg" />
        <div className="card__title">
          <h3>{p.nome}</h3>
          <p>
            <code>{p.id}/</code> · {TIPO_DE_PROVEDOR[p.tipo]?.rotulo ?? p.tipo}
          </p>
        </div>
        {p.autoRoute ? null : (
          <span className="badge badge--caution">
            <Icone nome="ban" />
            Fora do automático
          </span>
        )}
      </div>
      <div className="card__body">
        {p.contas.length ? (
          <div className="acc-lamps">
            {p.contas.map((c) => (
              <span key={c.id} className="acc-lamp" title={ESTADO_DA_CONTA[c.status]?.rotulo}>
                <Lampada tipo={ESTADO_DA_CONTA[c.status]?.lamp ?? 'off'} pulsando={c.status === 'cooldown'} />
                <span className="t-mono">{c.alias}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="t-sm t-faint">Nenhuma conta: o provedor não atende.</p>
        )}
        {comCota.length ? (
          <div className="stack-2">
            {comCota.map((c) => {
              const q = c.cotas[0]!;
              return <Medidor key={c.id} rotulo={`${c.alias} · ${q.rotulo}`} usado={q.usadoPct} direita={q.renovaEm ? `renova ${daqui(q.renovaEm, agora)}` : undefined} />;
            })}
          </div>
        ) : p.contas.length ? (
          <p className="t-sm t-faint">Sem cota por janela: limitado por requisições por minuto.</p>
        ) : null}
      </div>
      <div className="card__foot">
        <span className="chip">
          <Icone nome="route" />
          {ESTRATEGIA[p.estrategia]?.rotulo ?? p.estrategia}
        </span>
        {p.sticky ? (
          <span className="chip">
            <Icone nome="link" />
            Afinidade
          </span>
        ) : null}
        <span className="push t-xs">
          {num(requisicoes)} req · {tokens(usados)} tokens/24 h
        </span>
      </div>
    </Link>
  );
}

export default async function Provedores() {
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const podeEditar = pode(usuario.papel, 'roteamento.editar');
  const [provedores, catalogo] = await Promise.all([listarProvedores(agora), podeEditar ? catalogoParaConectar() : Promise.resolve([])]);
  const tipos = Object.entries(TIPO_DE_PROVEDOR) as Array<[keyof typeof TIPO_DE_PROVEDOR, (typeof TIPO_DE_PROVEDOR)[string]]>;

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        sobretitulo="Roteamento"
        titulo="Provedores e contas"
        descricao="Cada provedor aceita várias contas. A estratégia escolhe qual conta atende, e o roteador troca sozinho quando uma esgota a cota, falha ou entra em espera."
        acoes={podeEditar ? <BotaoConectar itens={catalogo} /> : undefined}
      />
      {provedores.length ? (
        <>
          <Leituras>
            {tipos.map(([k, v]) => {
              const ps = provedores.filter((p) => p.tipo === k);
              const n = ps.reduce((s, p) => s + p.contas.length, 0);
              return <Leitura key={k} rotulo={v.rotulo} valor={<>{n} <small>{n === 1 ? 'conta' : 'contas'}</small></>} meta={ps.map((p) => p.nome).join(', ') || 'nenhum provedor'} />;
            })}
          </Leituras>
          {tipos.map(([k, v]) => {
            const ps = provedores.filter((p) => p.tipo === k);
            if (!ps.length) return null;
            return (
              <section key={k} className="stack">
                <div className="section-title">
                  <h2 className="t-label">{v.rotulo}</h2>
                  <span className="t-xs t-faint">{v.descricao}</span>
                </div>
                <div className="grid-auto">
                  {ps.map((p) => (
                    <CartaoDoProvedor key={p.id} p={p} agora={agora} />
                  ))}
                </div>
              </section>
            );
          })}
        </>
      ) : (
        <Vazio icone="plug" titulo="Nenhum provedor conectado" texto={podeEditar ? 'Conecte o primeiro provedor para o roteador ter por onde mandar as requisições.' : 'Peça a quem administra a instância para conectar um provedor.'}>
          {podeEditar ? <BotaoConectar itens={catalogo} /> : null}
        </Vazio>
      )}
    </div>
  );
}
