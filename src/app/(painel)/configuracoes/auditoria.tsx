// Aba Auditoria das Configurações (o "Registro de auditoria" do protótipo): quem mudou o quê, quando e de onde, com o
// antes/depois de cada mudança. Filtro por assunto e pessoa pela URL (formulário GET do Next, sem recarregar), página
// de 50 em 50 e o CSV com os mesmos filtros.
import Form from 'next/form';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { Cartao, Vazio } from '@/components/pecas';
import { Seletor } from '@/components/seletor';
import { opcoesDoMapa, opcoesSimples } from '@/components/seletor-lista';
import { textosDaAuditoria } from '@/i18n/auditoria';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import { formatoDoPedido, idiomaDoPedido, textosDe } from '@/i18n/servidor';
import { diferencas } from '@/lib/auditoria-texto';
import { urlDaAuditoria } from '@/lib/url';
import { listarAuditoria, paraUrl, type FiltrosDaAuditoria } from '@/server/painel/auditoria';

export async function RegistroDeAuditoria({ filtros, fuso }: { filtros: FiltrosDaAuditoria; fuso: string }) {
  const idioma = await idiomaDoPedido();
  const [{ itens, proximo, pessoas }, t, formato, { assuntos }] = await Promise.all([listarAuditoria(filtros, idioma), textosDe(textosDasConfiguracoes), formatoDoPedido(), textosDe(textosDaAuditoria)]);
  const a = t.auditoria;
  const datas = formato.noFuso(fuso);
  const base = paraUrl(filtros);
  return (
    <Cartao
      titulo={a.titulo}
      descricao={a.texto}
      acoes={
        <a className="btn btn--sm" href={urlDaAuditoria(base, '/configuracoes/auditoria/csv')} download>
          <Icone nome="download" />
          {a.exportar}
        </a>
      }
      corpo="colado"
    >
      <Form action="/configuracoes" className="filters auditoria-filtros">
        <input type="hidden" name="aba" value="auditoria" />
        <div className="field">
          <label htmlFor="a-assunto">{a.assunto}</label>
          <Seletor id="a-assunto" name="assunto" valorInicial={filtros.assunto ?? ''} opcoes={[{ valor: '', rotulo: a.todosOsAssuntos }, ...opcoesDoMapa(assuntos)]} />
        </div>
        <div className="field">
          <label htmlFor="a-pessoa">{a.quem}</label>
          <Seletor id="a-pessoa" name="pessoa" valorInicial={filtros.pessoa ?? ''} opcoes={[{ valor: '', rotulo: a.todoMundo }, ...opcoesSimples(pessoas)]} />
        </div>
        <button type="submit" className="btn">
          <Icone nome="filter" />
          {a.filtrar}
        </button>
      </Form>

      {!itens.length ? (
        <Vazio icone="history" titulo={a.vazio.titulo} texto={filtros.assunto || filtros.pessoa ? a.vazio.comFiltro : a.vazio.semFiltro} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{a.colunas.quando}</th>
                <th>{a.colunas.quem}</th>
                <th>{a.colunas.oQue}</th>
                <th>{a.colunas.detalhe}</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => {
                const mudou = diferencas(i.antes, i.depois);
                return (
                  <tr key={i.id}>
                    <td className="t-sm t-nowrap">{datas.diaHora(i.em)}</td>
                    <td>{i.quem}</td>
                    <td>
                      <span className="cell-main">
                        <strong>{i.rotulo}</strong>
                        {i.alvo ? <span className="t-mono">{i.alvo}</span> : null}
                      </span>
                    </td>
                    <td className="t-sm t-muted">
                      <div className="stack-2">
                        {i.detalhe ? <span>{i.detalhe}</span> : null}
                        {mudou.length ? (
                          <details className="auditoria-mudou">
                            <summary>{a.mudaram(mudou.length)}</summary>
                            <dl className="kv">
                              {mudou.map((m) => (
                                <div key={m.campo} className="kv-par">
                                  <dt className="t-mono">{m.campo}</dt>
                                  <dd>
                                    <span className="t-mono">{m.antes}</span> → <span className="t-mono">{m.depois}</span>
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </details>
                        ) : null}
                        {!i.detalhe && !mudou.length ? <span>—</span> : null}
                      </div>
                    </td>
                    <td className="t-mono t-sm">{i.ip ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtros.antes || proximo ? (
        <div className="row row-wrap auditoria-paginas">
          {filtros.antes ? (
            <Link className="btn btn--sm" href={urlDaAuditoria(base)}>
              <Icone nome="chevron-left" />
              {a.maisRecentes}
            </Link>
          ) : null}
          {proximo ? (
            <Link className="btn btn--sm" href={urlDaAuditoria({ ...base, antes: proximo })}>
              {a.maisAntigos}
              <Icone nome="chevron-right" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </Cartao>
  );
}
