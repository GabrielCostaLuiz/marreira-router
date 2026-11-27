// Conteúdo da tela Endpoint: todo fixo (rotas, sintaxe e cabeçalhos vêm de `src/lib/api-publica.ts`), então a página e
// o esqueleto dela mostram o mesmo, sem osso: a tela aparece inteira no clique.
import Link from 'next/link';
import { CopiaEmLinha } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { Lampada } from '@/components/pecas';
import { CABECALHOS_DA_API, ROTAS_DA_API, SINTAXE_DO_SELETOR } from '@/lib/api-publica';
import { linkPublico } from '@/lib/url';

export function ConteudoDoEndpoint() {
  const v1 = linkPublico('/v1');
  return (
    <>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Endereço da API</h2>
              <p>O mesmo para todos os formatos; o caminho diz qual é. Toda rota /v1 e /v1beta exige uma chave.</p>
            </div>
            <span className="status">
              <Lampada tipo="go" pulsando />
              Atendendo
            </span>
          </div>
          <div className="card__body stack-4">
            <CopiaEmLinha texto={v1} rotulo="Copiar endereço" />
            <div className="table-wrap">
              <table className="table table--routes">
                <thead>
                  <tr>
                    <th>Método</th>
                    <th>Rota</th>
                    <th>Formato</th>
                  </tr>
                </thead>
                <tbody>
                  {ROTAS_DA_API.map((r) => (
                    <tr key={r.caminho}>
                      <td>
                        <span className="badge">{r.metodo}</span>
                      </td>
                      <td>
                        <span className="cell-main">
                          <strong className="t-mono">{r.caminho}</strong>
                          <span>{r.nota}</span>
                        </span>
                      </td>
                      <td>{r.formato}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-sm t-muted">
              A chave vai em <code>Authorization: Bearer mr_live_…</code> ou <code>x-api-key</code>. Pedido sem <code>stream</code> responde JSON. Para apontar uma ferramenta de código sem mexer na configuração dela, use{' '}
              <Link className="link" href="/integracoes">
                Integrações
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Escolher contas pela requisição</h2>
              <p>Só em chaves com &quot;deixar o cliente escolher contas&quot;; nas outras, o pedido é recusado (403).</p>
            </div>
          </div>
          <div className="card__body">
            <dl className="syntax">
              {SINTAXE_DO_SELETOR.map((s) => (
                <div key={s.exemplo}>
                  <dt>
                    <code>{s.exemplo}</code>
                  </dt>
                  <dd>{s.efeito}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Cabeçalhos X-MR</h2>
              <p>Nunca seguem ao provedor.</p>
            </div>
          </div>
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cabeçalho</th>
                  <th>Sentido</th>
                  <th>O que faz</th>
                </tr>
              </thead>
              <tbody>
                {CABECALHOS_DA_API.map((c) => (
                  <tr key={c.nome}>
                    <td>
                      <span className="cell-main">
                        <strong className="t-mono">{c.nome}</strong>
                        <span className="t-mono">{c.exemplo}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`badge${c.sentido === 'resposta' ? ' badge--info' : ''}`}>{c.sentido}</span>
                    </td>
                    <td className="t-sm">{c.efeito}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="callout">
          <Icone nome="flask" />
          <div className="callout__body">
            <strong>Quer ver por onde um pedido iria?</strong>
            <span>
              O{' '}
              <Link className="link" href="/simulador">
                Simulador de rota
              </Link>{' '}
              mostra o plano sem chamar provedor, o mesmo que o cabeçalho X-MR-Dry-Run devolve.
            </span>
          </div>
        </div>
    </>
  );
}
