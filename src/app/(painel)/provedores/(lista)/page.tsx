import Link from 'next/link';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Lampada, Leitura, Leituras, Medidor, Selo, Vazio } from '@/components/pecas';
import { seloDoProvedor } from '@/lib/selos';
import { pode } from '@/server/auth/papeis';
import { exigirPermissao } from '@/server/auth/sessao';
import { catalogoParaConectar, listarProvedores, type ResumoDoProvedor } from '@/server/painel/provedores';
import { agoraDaRequisicao } from '@/server/painel/relogio';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { textosComuns } from '@/i18n/comum';
import { textosDosProvedores } from '@/i18n/provedores';
import { formatoDoPedido, rotulosDoPedido, textosDe } from '@/i18n/servidor';
import { BotaoConectar } from '../conectar';
import { tituloDaTela } from '../../titulo';

export const generateMetadata = tituloDaTela('providers');

async function CartaoDoProvedor({ p, agora }: { p: ResumoDoProvedor; agora: number }) {
  const [t, { daqui, num, tokens }, { ESTADO_DA_CONTA, ESTRATEGIA, TIPO_DE_PROVEDOR, janelaDeCota }] = await Promise.all([textosDe(textosDosProvedores), formatoDoPedido(), rotulosDoPedido()]);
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
            {t.lista.cartao.foraDoAutomatico}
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
          <p className="t-sm t-faint">{t.lista.cartao.semContas}</p>
        )}
        {comCota.length ? (
          <div className="stack-2">
            {comCota.map((c) => {
              const q = c.cotas[0]!;
              return <Medidor key={c.id} rotulo={`${c.alias} · ${janelaDeCota(q.rotulo)}`} usado={q.usadoPct} direita={q.renovaEm ? t.lista.cartao.renova(daqui(q.renovaEm, agora)) : undefined} />;
            })}
          </div>
        ) : p.contas.length ? (
          <p className="t-sm t-faint">{t.lista.cartao.semCota}</p>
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
            {t.lista.cartao.afinidade}
          </span>
        ) : null}
        <span className="push t-xs">{t.lista.cartao.consumo(num(requisicoes), tokens(usados))}</span>
      </div>
    </Link>
  );
}

export default async function Provedores() {
  const [cabecalhos, t, c, { TIPO_DE_PROVEDOR }] = await Promise.all([textosDe(textosDosCabecalhos), textosDe(textosDosProvedores), textosDe(textosComuns), rotulosDoPedido()]);
  const usuario = await exigirPermissao('painel.ver');
  const agora = agoraDaRequisicao();
  const podeEditar = pode(usuario.papel, 'roteamento.editar');
  const [provedores, catalogo] = await Promise.all([listarProvedores(agora), podeEditar ? catalogoParaConectar() : Promise.resolve([])]);
  const tipos = Object.entries(TIPO_DE_PROVEDOR);

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.provedores}
        acoes={podeEditar ? <BotaoConectar itens={catalogo} /> : undefined}
      />
      {provedores.length ? (
        <>
          <Leituras>
            {tipos.map(([k, v]) => {
              const ps = provedores.filter((p) => p.tipo === k);
              const n = ps.reduce((s, p) => s + p.contas.length, 0);
              return <Leitura key={k} rotulo={v.rotulo} valor={<>{n} <small>{n === 1 ? c.plural.conta[0] : c.plural.conta[1]}</small></>} meta={ps.map((p) => p.nome).join(', ') || t.lista.nenhumProvedor} />;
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
        <Vazio icone="plug" titulo={t.lista.vazio.titulo} texto={podeEditar ? t.lista.vazio.comPermissao : t.lista.vazio.semPermissao}>
          {podeEditar ? <BotaoConectar itens={catalogo} /> : null}
        </Vazio>
      )}
    </div>
  );
}
