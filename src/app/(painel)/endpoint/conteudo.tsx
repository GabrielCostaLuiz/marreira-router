// Conteúdo da tela Endpoint: fixo (rotas, sintaxe e cabeçalhos vêm de `src/lib/api-publica.ts`, no idioma de quem pediu),
// então a página e o esqueleto dela mostram o mesmo, sem osso: a tela aparece inteira no clique. O que vem do banco (o
// tráfego por rota) entra por `depoisDoEndereco`, e o `loading.tsx` põe ali o esqueleto dele.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CopiaEmLinha } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { Lampada } from '@/components/pecas';
import { textosDaCasca } from '@/i18n/casca';
import { textosDoEndpoint } from '@/i18n/endpoint';
import { rico } from '@/i18n/rico';
import { idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { cabecalhosDaApi, rotasDaApi, sintaxeDoSeletor } from '@/lib/api-publica';
import { linkPublico } from '@/lib/url';

/** `depoisDoEndereco` entra logo abaixo do cartão do endereço: é onde a página põe o tráfego por rota (dado do banco). */
export async function ConteudoDoEndpoint({ depoisDoEndereco }: { depoisDoEndereco?: ReactNode }) {
  const [idioma, t, casca] = await Promise.all([idiomaDoPedido(), textosDe(textosDoEndpoint), textosDe(textosDaCasca)]);
  const v1 = linkPublico('/v1');
  return (
    <>
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.endereco.titulo}</h2>
              <p>{t.endereco.texto}</p>
            </div>
            <span className="status">
              <Lampada tipo="go" pulsando />
              {t.endereco.atendendo}
            </span>
          </div>
          <div className="card__body stack-4">
            <CopiaEmLinha texto={v1} rotulo={t.endereco.copiar} />
            <div className="table-wrap">
              <table className="table table--routes">
                <thead>
                  <tr>
                    <th>{t.endereco.metodo}</th>
                    <th>{t.endereco.rota}</th>
                    <th>{t.endereco.formato}</th>
                  </tr>
                </thead>
                <tbody>
                  {rotasDaApi(idioma).map((r) => (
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
              {rico(t.endereco.chave)}{' '}
              <Link className="link" href="/integracoes">
                {casca.telas.integrations}
              </Link>
              .
            </p>
          </div>
        </section>

        {depoisDoEndereco}

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.seletor.titulo}</h2>
              <p>{t.seletor.texto}</p>
            </div>
          </div>
          <div className="card__body">
            <dl className="syntax">
              {sintaxeDoSeletor(idioma).map((s) => (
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
              <h2>{t.cabecalhos.titulo}</h2>
              <p>{t.cabecalhos.texto}</p>
            </div>
          </div>
          <div className="card__body card__body--flush table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t.cabecalhos.cabecalho}</th>
                  <th>{t.cabecalhos.sentido}</th>
                  <th>{t.cabecalhos.oQueFaz}</th>
                </tr>
              </thead>
              <tbody>
                {cabecalhosDaApi(idioma).map((c) => (
                  <tr key={c.nome}>
                    <td>
                      <span className="cell-main">
                        <strong className="t-mono">{c.nome}</strong>
                        <span className="t-mono">{c.exemplo}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`badge${c.sentido === 'resposta' ? ' badge--info' : ''}`}>{c.sentidoTexto}</span>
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
            <strong>{t.simulador.titulo}</strong>
            <span>
              {t.simulador.antes}{' '}
              <Link className="link" href="/simulador">
                {t.simulador.link}
              </Link>{' '}
              {t.simulador.depois}
            </span>
          </div>
        </div>
    </>
  );
}
