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
import { dinheiro, ms, noFuso, num } from '@/lib/formato';
import { motivoLegivel } from '@/lib/rotulos';
import type { DetalheDaRequisicao } from '@/server/painel/requisicoes';

const RESULTADO = { ok: 'Serviu', failed: 'Falhou', skipped: 'Pulada' } as const;

export function GavetaDaRequisicao({ r, fuso, aoFecharIrPara }: { r: DetalheDaRequisicao; fuso: string; aoFecharIrPara: string }) {
  const roteador = useRouter();
  const copiar = useCopiar();
  const datas = noFuso(fuso);
  const fechar = () => roteador.replace(aoFecharIrPara, { scroll: false });
  const servida = r.tentativas.find((t) => t.resultado === 'ok');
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
            Requisição <span className="t-mono">{r.id}</span>
          </h2>
          <p className="row-2 row-wrap">
            <span>
              {datas.dataLonga(r.em)}, {datas.hora(r.em)} · {r.cliente ?? 'cliente desconhecido'}
            </span>
            <SeloDeStatus status={r.status} />
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={fechar}>
          <Icone nome="x" />
        </button>
      </header>
      <div className="dlg__body">
        <dl className="kv">
          <dt>Chave</dt>
          <dd>
            {r.chave ? (
              <>
                <Link className="link" href={`/chaves/${r.chave.id}`}>
                  {r.chave.nome}
                </Link>{' '}
                <span className="t-faint t-mono">{r.chave.mascara}</span>
              </>
            ) : (
              <span className="t-faint">sem chave válida</span>
            )}
          </dd>
          <dt>Cliente</dt>
          <dd className="t-mono">{r.userAgent ?? '—'}</dd>
          <dt>Endpoint</dt>
          <dd className="t-mono">
            {r.endpoint}
            {r.stream ? ' · streaming' : ''}
          </dd>
          <dt>Modelo pedido</dt>
          <dd className="t-mono">
            {r.pedido}
            {r.seletor ? <span className="t-faint"> · seletor {r.seletor}</span> : null}
          </dd>
          <dt>Rota final</dt>
          <dd>{r.conta ? <span className="t-mono">{`${r.conta} · ${r.modeloServido ?? '?'}`}</span> : <span className="t-stop">{motivoLegivel(r.motivoDoBloqueio)}</span>}</dd>
          <dt>Tokens</dt>
          <dd>
            {r.entrada === null && r.saida === null ? (
              <span className="t-faint">o provedor não relatou</span>
            ) : (
              <>
                {num(r.entrada ?? 0)} de entrada{r.cache ? ` (${num(r.cache)} do cache)` : ''} · {num(r.saida ?? 0)} de saída
                {r.estimado ? <span className="t-faint"> · estimado</span> : null}
              </>
            )}
          </dd>
          <dt>Custo</dt>
          <dd>
            {r.custoUsd ? dinheiro(r.custoUsd) : 'Sem custo por uso (assinatura, grátis ou local)'}
            {r.equivalenteUsd ? <span className="t-faint"> · equivalente por API: {dinheiro(r.equivalenteUsd)}</span> : null}
          </dd>
          <dt>Tempo</dt>
          <dd>
            {ms(r.latenciaMs)} no total{r.primeiroTokenMs !== null ? ` · primeiro token em ${ms(r.primeiroTokenMs)}` : ''}
          </dd>
        </dl>

        {r.tentativas.length ? (
          <section className="stack-3">
            <h3 className="t-label">Tentativas</h3>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Estágio</th>
                    <th>Conta</th>
                    <th>Resultado</th>
                    <th className="num">Latência</th>
                  </tr>
                </thead>
                <tbody>
                  {r.tentativas.map((t) => (
                    <tr key={t.posicao}>
                      <td className="t-mono">{t.posicao + 1}</td>
                      <td>{t.estagio + 1}</td>
                      <td>
                        <span className="cell-main">
                          <strong className="t-mono">{t.conta}</strong>
                          <span className="t-mono">{t.modelo}</span>
                        </span>
                      </td>
                      <td>
                        <span className={t.resultado === 'ok' ? 't-go' : t.resultado === 'failed' ? 't-stop' : 't-faint'}>
                          {RESULTADO[t.resultado] ?? t.resultado}
                          {t.status ? ` · ${t.status}` : ''}
                        </span>
                        {t.erro ? <p className="t-xs t-faint acc-err" title={t.erro}>{t.erro}</p> : null}
                      </td>
                      <td className="num">{t.latenciaMs !== null ? ms(t.latenciaMs) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className="stack-3">
          <h3 className="t-label">Rastro da decisão</h3>
          <Rastro passos={r.rastro} />
        </section>

        <section className="stack-3">
          <h3 className="t-label">Cabeçalhos devolvidos ao cliente</h3>
          <BlocoDeCodigo titulo="Resposta" codigo={cabecalhos.join('\n')} />
        </section>

        <div className="callout">
          <Icone nome="lock" />
          <div className="callout__body">
            <strong>O conteúdo da conversa não foi guardado.</strong>
            <span>O roteador registra só metadados: quem pediu, a rota, o uso e o tempo.</span>
          </div>
        </div>
      </div>
      <footer className="dlg__foot">
        <button type="button" className="btn" onClick={() => copiar(r.id, 'ID da requisição copiado')}>
          <Icone nome="copy" />
          Copiar ID
        </button>
        <button type="button" className="btn btn--primary" onClick={fechar}>
          Fechar
        </button>
      </footer>
    </Dialogo>
  );
}
