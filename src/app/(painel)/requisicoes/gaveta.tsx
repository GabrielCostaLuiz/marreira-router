'use client';
// Gaveta com o detalhe de uma requisição (aberta por `?id=`): o que foi pedido, a rota que tomou, as tentativas, o
// rastro da decisão e os cabeçalhos que voltaram ao cliente. Fechar tira o `id` da URL e mantém os filtros.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCopiar, BlocoDeCodigo } from '@/components/copiar';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { SeloDeStatus } from '@/components/pecas';
import { Rastro } from '@/components/rastro';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { textosDasRequisicoes } from '@/i18n/requisicoes';
import type { DetalheDaRequisicao } from '@/server/painel/requisicoes';

export function GavetaDaRequisicao({ r, fuso, aoFecharIrPara }: { r: DetalheDaRequisicao; fuso: string; aoFecharIrPara: string }) {
  const t = useTextos(textosDasRequisicoes);
  const c = useTextos(textosComuns);
  const { dinheiro, ms, noFuso, num } = useFormato();
  const { motivoLegivel } = useRotulos();
  const roteador = useRouter();
  const copiar = useCopiar();
  const datas = noFuso(fuso);
  const fechar = () => roteador.replace(aoFecharIrPara, { scroll: false });
  const servida = r.tentativas.find((a) => a.resultado === 'ok');
  const cabecalhos = [
    `X-MR-Request-Id: ${r.id}`,
    r.conta && r.modeloServido ? `X-MR-Served: ${r.conta} ${r.modeloServido}` : null,
    r.combo && servida ? `X-MR-Route: ${r.combo}#${servida.estagio + 1}` : null,
  ].filter(Boolean);

  return (
    <Dialogo aberto aoFechar={fechar} classe="sheet sheet--wide" rotuloId="gaveta-req">
      <header className="dlg__head">
        <div className="grow">
          <h2 id="gaveta-req">
            {t.gaveta.titulo} <span className="t-mono">{r.id}</span>
          </h2>
          <p className="row-2 row-wrap">
            <span>
              {datas.dataLonga(r.em)}, {datas.hora(r.em)} · {r.cliente ?? t.gaveta.clienteDesconhecido}
            </span>
            <SeloDeStatus status={r.status} />
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={fechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <dl className="kv">
          <dt>{t.gaveta.chave}</dt>
          <dd>
            {r.chave ? (
              <>
                <Link className="link" href={`/chaves/${r.chave.id}`}>
                  {r.chave.nome}
                </Link>{' '}
                <span className="t-faint t-mono">{r.chave.mascara}</span>
              </>
            ) : (
              <span className="t-faint">{t.gaveta.semChave}</span>
            )}
          </dd>
          <dt>{t.colunas.cliente}</dt>
          <dd className="t-mono">{r.userAgent ?? '—'}</dd>
          <dt>{t.gaveta.endpoint}</dt>
          <dd className="t-mono">
            {r.endpoint}
            {r.stream ? ` · ${t.gaveta.streaming}` : ''}
          </dd>
          <dt>{t.gaveta.modeloPedido}</dt>
          <dd className="t-mono">
            {r.pedido}
            {r.seletor ? <span className="t-faint"> · {t.gaveta.seletor} {r.seletor}</span> : null}
          </dd>
          <dt>{t.colunas.rotaFinal}</dt>
          <dd>{r.conta ? <span className="t-mono">{`${r.conta} · ${r.modeloServido ?? '?'}`}</span> : <span className="t-stop">{motivoLegivel(r.motivoDoBloqueio)}</span>}</dd>
          <dt>{t.colunas.tokens}</dt>
          <dd>
            {r.entrada === null && r.saida === null ? (
              <span className="t-faint">{t.gaveta.semUso}</span>
            ) : (
              <>
                {t.gaveta.tokens(num(r.entrada ?? 0), num(r.saida ?? 0), r.cache ? num(r.cache) : null, r.escritaDeCache ? num(r.escritaDeCache) : null)}
                {r.estimado ? <span className="t-faint"> · {t.gaveta.estimado}</span> : null}
              </>
            )}
          </dd>
          <dt>{t.colunas.custo}</dt>
          <dd>
            {r.custoUsd ? dinheiro(r.custoUsd) : t.gaveta.semCusto}
            {r.equivalenteUsd ? <span className="t-faint"> · {t.gaveta.equivalente(dinheiro(r.equivalenteUsd))}</span> : null}
          </dd>
          {r.compressao ? (
            <>
              <dt>{t.gaveta.compressao}</dt>
              <dd>
                <Compressao c={r.compressao} />
              </dd>
            </>
          ) : null}
          <dt>{t.gaveta.tempo}</dt>
          <dd>
            {t.gaveta.noTotal(ms(r.latenciaMs))}
            {r.primeiroTokenMs !== null ? ` · ${t.gaveta.primeiroToken(ms(r.primeiroTokenMs))}` : ''}
          </dd>
        </dl>

        {r.tentativas.length ? (
          <section className="stack-3">
            <h3 className="t-label">{t.colunas.tentativas}</h3>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t.gaveta.tabela.estagio}</th>
                    <th>{t.gaveta.tabela.conta}</th>
                    <th>{t.gaveta.tabela.resultado}</th>
                    <th className="num">{t.colunas.latencia}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.tentativas.map((a) => (
                    <tr key={a.posicao}>
                      <td className="t-mono">{a.posicao + 1}</td>
                      <td>{a.estagio + 1}</td>
                      <td>
                        <span className="cell-main">
                          <strong className="t-mono">{a.conta}</strong>
                          <span className="t-mono">{a.modelo}</span>
                        </span>
                      </td>
                      <td>
                        <span className={a.resultado === 'ok' ? 't-go' : a.resultado === 'failed' ? 't-stop' : 't-faint'}>
                          {t.gaveta.resultado[a.resultado] ?? a.resultado}
                          {a.status ? ` · ${a.status}` : ''}
                        </span>
                        {a.erro ? <p className="t-xs t-faint acc-err" title={a.erro}>{a.erro}</p> : null}
                      </td>
                      <td className="num">{a.latenciaMs !== null ? ms(a.latenciaMs) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className="stack-3">
          <h3 className="t-label">{t.gaveta.rastro}</h3>
          <Rastro passos={r.rastro} />
        </section>

        <section className="stack-3">
          <h3 className="t-label">{t.gaveta.cabecalhosDevolvidos}</h3>
          <BlocoDeCodigo titulo={t.gaveta.resposta} codigo={cabecalhos.join('\n')} />
        </section>

        <div className="callout">
          <Icone nome="lock" />
          <div className="callout__body">
            <strong>{t.gaveta.semConteudo.titulo}</strong>
            <span>{t.gaveta.semConteudo.texto}</span>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={() => copiar(r.id, t.gaveta.idCopiado)}>
          <Icone nome="copy" />
          {t.gaveta.copiarId}
        </button>
        <button type="button" className="btn btn--primary" onClick={fechar}>
          {c.fechar}
        </button>
      </footer>
    </Dialogo>
  );
}

/** O que o compressor fez (ou faria) no pedido, e a resposta concisa. */
function Compressao({ c }: { c: NonNullable<DetalheDaRequisicao['compressao']> }) {
  const t = useTextos(textosDasRequisicoes).gaveta;
  const nomes = useTextos(textosDaCompressao);
  const { num, pct, dinheiro } = useFormato();
  const perfil = nomes.perfil[c.perfil];
  const tirados = c.antes - c.depois;
  const partes: string[] = [];
  if (c.modo !== 'desligado') {
    partes.push(tirados ? (c.modo === 'aplicar' ? t.comprimiu : t.observou)(perfil, num(c.antes), num(c.depois), pct((tirados / c.antes) * 100, 1)) : t.nadaAEncolher(perfil));
    if (tirados && c.tokens) partes.push((c.modo === 'aplicar' ? t.economizou : t.economizaria)(num(c.tokens), c.usd ? dinheiro(c.usd) : null) + (c.estimado ? ` (${t.estimado})` : ''));
  }
  if (c.concisa !== 'desligada') partes.push(t.concisa(nomes.concisa[c.concisa]));
  return <>{partes.join(' · ')}</>;
}
