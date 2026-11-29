'use client';
// Aba Catálogo: a tabela de modelos com filtro (nome, família, visão), quem serve cada um, a edição de preço/contexto
// e o "Completar pelo motor". Gravar responde em modal.
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { dinheiro, plural, tokens } from '@/lib/formato';
import { seloDoProvedor } from '@/lib/selos';
import type { ModeloDaLista } from '@/server/painel/modelos';
import { acaoCompletarCatalogo, acaoEditarModeloDoCatalogo } from './acoes';

const CAPACIDADES = { tools: ['wrench', 'Ferramentas'], vision: ['image', 'Visão'], reasoning: ['sparkles', 'Raciocínio'] } as const;
type Capacidade = keyof typeof CAPACIDADES;

type Servido = ModeloDaLista['servidoPor'];

function Servidores({ lista }: { lista: Servido }) {
  if (!lista.length) return <span className="t-faint t-sm">nenhum provedor conectado</span>;
  return (
    <div className="served-list">
      {lista.map((p) => {
        const selo = seloDoProvedor({ id: p.id, nome: p.nome });
        return (
          <span key={p.id} className="served" title={`${p.nome}: ${p.atendendo} de ${p.total} contas atendendo`}>
            <span className="mono-badge mono-badge--sm" style={{ ['--h' as string]: selo.cor }} aria-hidden="true">
              {selo.sigla}
            </span>
            <span className="t-xs">
              {p.atendendo}/{p.total}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function DialogoDoModelo({ modelo, aoFechar }: { modelo: ModeloDaLista | null; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modelo || !conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const numero = (k: string) => Number(String(fd.get(k) ?? '').replace(',', '.'));
    const r = await chamar(async () => await acaoEditarModeloDoCatalogo(modelo.id, {
      nome: String(fd.get('nome') ?? '').trim(),
      contexto: numero('contexto'),
      precoEntrada: numero('entrada'),
      precoSaida: numero('saida'),
      capacidades: (Object.keys(CAPACIDADES) as Capacidade[]).filter((c) => fd.get(`cap-${c}`) === 'on'),
    }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: 'Modelo salvo', mensagem: <>O preço e o contexto de <code>{modelo.id}</code> valem a partir da próxima requisição. O que já foi registrado não muda.</> });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={modelo !== null} aoFechar={aoFechar} rotuloId="dlg-modelo">
      {modelo ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-modelo">
                Editar <code>{modelo.id}</code>
              </h2>
              <p>Preço de referência por milhão de tokens: é a base do custo das contas por uso e do “equivalente por API” das assinaturas.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="m-nome">
                  Nome de exibição <span className="field__req">*</span>
                </label>
                <input className="input" id="m-nome" name="nome" required maxLength={80} defaultValue={modelo.nome} />
              </div>
              <div className="field">
                <label htmlFor="m-entrada">
                  Entrada (US$ / 1M) <span className="field__req">*</span>
                </label>
                <input className="input" id="m-entrada" name="entrada" type="number" min={0} max={10000} step="0.0001" inputMode="decimal" required defaultValue={modelo.precoEntrada} />
              </div>
              <div className="field">
                <label htmlFor="m-saida">
                  Saída (US$ / 1M) <span className="field__req">*</span>
                </label>
                <input className="input" id="m-saida" name="saida" type="number" min={0} max={10000} step="0.0001" inputMode="decimal" required defaultValue={modelo.precoSaida} />
              </div>
              <div className="field">
                <label htmlFor="m-contexto">
                  Contexto (tokens) <span className="field__req">*</span>
                </label>
                <input className="input" id="m-contexto" name="contexto" type="number" min={1000} max={10000000} step={1} required defaultValue={modelo.contexto} />
                <span className="field__hint">Pedido maior que isto pula a conta, com o motivo no rastro.</span>
              </div>
              <fieldset className="field">
                <legend className="field__label">Capacidades</legend>
                <div className="stack-2">
                  {(Object.keys(CAPACIDADES) as Capacidade[]).map((c) => (
                    <label key={c} className="check">
                      <input type="checkbox" name={`cap-${c}`} defaultChecked={modelo.capacidades.includes(c)} />
                      {CAPACIDADES[c][1]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="check" />
              {enviando ? 'Salvando…' : 'Salvar modelo'}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

export function TabelaDoCatalogo({ modelos, semPreco, podeEditar }: { modelos: ModeloDaLista[]; semPreco: Array<{ id: string; servidoPor: Servido }>; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const [busca, setBusca] = useState('');
  const [familia, setFamilia] = useState('');
  const [soVisao, setSoVisao] = useState(false);
  const [editando, setEditando] = useState<ModeloDaLista | null>(null);
  const [completando, setCompletando] = useState(false);
  const familias = useMemo(() => [...new Set(modelos.map((m) => m.familia))], [modelos]);
  const q = busca.trim().toLowerCase();
  const lista = modelos.filter((m) => (!q || `${m.id} ${m.nome}`.toLowerCase().includes(q)) && (!familia || m.familia === familia) && (!soVisao || m.capacidades.includes('vision')));

  async function completar() {
    setCompletando(true);
    const r = await tentar(() => acaoCompletarCatalogo());
    setCompletando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível completar', mensagem: r.mensagem });
    const { criados, semPreco: faltam } = r.dados;
    mostrar({
      ok: true,
      titulo: criados.length ? `${plural(criados.length, 'modelo entrou', 'modelos entraram')} no catálogo` : 'O catálogo já estava completo',
      mensagem: (
        <>
          {criados.length ? (
            <>
              Com o preço e o contexto de referência do motor: <code>{criados.join(', ')}</code>.{' '}
            </>
          ) : null}
          {faltam.length ? `${plural(faltam.length, 'modelo servido continua', 'modelos servidos continuam')} sem preço conhecido: o custo deles aparece como “sem preço”.` : 'Todo modelo servido tem preço.'}
        </>
      ),
    });
    roteador.refresh();
  }

  return (
    <div className="stack-4">
      <div className="filters">
        <label className="input-affix grow">
          <Icone nome="search" />
          <span className="sr-only">Buscar modelo</span>
          <input className="input" placeholder="Buscar modelo" value={busca} onChange={(e) => setBusca(e.currentTarget.value)} />
        </label>
        <select className="select" aria-label="Família" value={familia} onChange={(e) => setFamilia(e.currentTarget.value)}>
          <option value="">Todas as famílias</option>
          {familias.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={soVisao} onChange={(e) => setSoVisao(e.currentTarget.checked)} />
          Só com visão
        </label>
      </div>
      <section className="card">
        {lista.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table table--modelos">
              <thead>
                <tr>
                  <th>Modelo</th>
                  <th>Família</th>
                  <th className="num">Contexto</th>
                  <th className="num">Entrada / 1M</th>
                  <th className="num">Saída / 1M</th>
                  <th>Capacidades</th>
                  <th>Servido por (contas atendendo)</th>
                  {podeEditar ? (
                    <th>
                      <span className="sr-only">Ações</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {lista.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <span className="cell-main">
                        <strong>{m.nome}</strong>
                        {m.nome !== m.id ? <span className="t-mono">{m.id}</span> : null}
                      </span>
                    </td>
                    <td>{m.familia}</td>
                    <td className="num">{tokens(m.contexto)}</td>
                    <td className="num">{m.precoEntrada ? dinheiro(m.precoEntrada) : 'grátis'}</td>
                    <td className="num">{m.precoSaida ? dinheiro(m.precoSaida) : 'grátis'}</td>
                    <td>
                      <div className="chip-list">
                        {m.capacidades
                          .filter((c): c is Capacidade => Object.hasOwn(CAPACIDADES, c))
                          .map((c) => (
                            <span key={c} className="badge" title={CAPACIDADES[c][1]}>
                              <Icone nome={CAPACIDADES[c][0]} />
                              {CAPACIDADES[c][1]}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td>
                      <Servidores lista={m.servidoPor} />
                    </td>
                    {podeEditar ? (
                      <td className="min">
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Editar ${m.id}`} onClick={() => setEditando(m)}>
                          <Icone nome="pencil" />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card__body">
            <Vazio icone="search" titulo={modelos.length ? 'Nenhum modelo encontrado' : 'Catálogo vazio'} texto={modelos.length ? 'Tente outro nome ou limpe os filtros.' : 'Conecte um provedor: os modelos dele entram aqui com o preço de referência do motor.'} />
          </div>
        )}
        {semPreco.length || podeEditar ? (
          <div className="card__foot">
            <Icone nome="info" />
            <span className="grow">
              {semPreco.length ? (
                <>
                  {plural(semPreco.length, 'modelo servido está', 'modelos servidos estão')} fora do catálogo, sem preço conhecido:{' '}
                  <span className="t-mono">{semPreco.map((m) => m.id).join(', ')}</span>. O custo deles aparece como “sem preço”.
                </>
              ) : (
                'Todo modelo que os provedores servem está no catálogo.'
              )}
            </span>
            {podeEditar ? (
              <button type="button" className="btn btn--sm" onClick={completar} disabled={completando}>
                <Icone nome="refresh" />
                {completando ? 'Completando…' : 'Completar pelo motor'}
              </button>
            ) : null}
          </div>
        ) : null}
      </section>
      {podeEditar ? <DialogoDoModelo key={editando?.id ?? 'nenhum'} modelo={editando} aoFechar={() => setEditando(null)} /> : null}
    </div>
  );
}
