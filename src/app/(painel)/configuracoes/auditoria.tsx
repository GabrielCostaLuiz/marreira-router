// Aba Auditoria das Configurações (o "Registro de auditoria" do protótipo): quem mudou o quê, quando e de onde, com o
// antes/depois de cada mudança. Filtro por assunto e pessoa pela URL (formulário GET do Next, sem recarregar), página
// de 50 em 50 e o CSV com os mesmos filtros.
import Form from 'next/form';
import Link from 'next/link';
import { Icone } from '@/components/icone';
import { Cartao, Vazio } from '@/components/pecas';
import { ASSUNTOS_DA_AUDITORIA, diferencas } from '@/lib/auditoria-texto';
import { noFuso } from '@/lib/formato';
import { urlDaAuditoria } from '@/lib/url';
import { listarAuditoria, paraUrl, type FiltrosDaAuditoria } from '@/server/painel/auditoria';

export async function RegistroDeAuditoria({ filtros, fuso }: { filtros: FiltrosDaAuditoria; fuso: string }) {
  const { itens, proximo, pessoas } = await listarAuditoria(filtros);
  const datas = noFuso(fuso);
  const base = paraUrl(filtros);
  return (
    <Cartao
      titulo="Registro de auditoria"
      descricao="Toda mudança de configuração e toda entrada no painel, com quem, quando e de onde. Não pode ser apagado pelo painel."
      acoes={
        <a className="btn btn--sm" href={urlDaAuditoria(base, '/configuracoes/auditoria/csv')} download>
          <Icone nome="download" />
          Exportar CSV
        </a>
      }
      corpo="colado"
    >
      <Form action="/configuracoes" className="filters auditoria-filtros">
        <input type="hidden" name="aba" value="auditoria" />
        <div className="field">
          <label htmlFor="a-assunto">Assunto</label>
          <select className="select" id="a-assunto" name="assunto" defaultValue={filtros.assunto ?? ''}>
            <option value="">Tudo</option>
            {Object.entries(ASSUNTOS_DA_AUDITORIA).map(([id, a]) => (
              <option key={id} value={id}>
                {a.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="a-pessoa">Quem</label>
          <select className="select" id="a-pessoa" name="pessoa" defaultValue={filtros.pessoa ?? ''}>
            <option value="">Todo mundo</option>
            {pessoas.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn">
          <Icone nome="filter" />
          Filtrar
        </button>
      </Form>

      {!itens.length ? (
        <Vazio icone="history" titulo="Nada registrado" texto={filtros.assunto || filtros.pessoa ? 'Nenhuma ação com esses filtros.' : 'As mudanças de configuração e as entradas no painel aparecem aqui.'} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Quem</th>
                <th>O que</th>
                <th>Detalhe</th>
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
                            <summary>
                              {mudou.length} {mudou.length === 1 ? 'campo mudou' : 'campos mudaram'}
                            </summary>
                            <dl className="kv">
                              {mudou.map((m) => (
                                <div key={m.campo} className="auditoria-campo">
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
              Mais recentes
            </Link>
          ) : null}
          {proximo ? (
            <Link className="btn btn--sm" href={urlDaAuditoria({ ...base, antes: proximo })}>
              Mais antigos
              <Icone nome="chevron-right" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </Cartao>
  );
}
