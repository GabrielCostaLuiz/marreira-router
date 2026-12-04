'use client';
// Aba Catálogo: a tabela de modelos com filtro (nome, família, visão), quem serve cada um, a edição de preço/contexto
// e o "Completar pelo motor". Gravar responde em modal.
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { IconesDeAnexo } from '@/components/anexos-do-modelo';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { opcoesSimples } from '@/components/seletor-lista';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDosModelos } from '@/i18n/modelos';
import { rico } from '@/i18n/rico';
import { seloDoProvedor } from '@/lib/selos';
import type { ModeloDaLista } from '@/server/painel/modelos';
import { acaoCompletarCatalogo, acaoEditarModeloDoCatalogo } from './acoes';

/** A imagem é do provedor: o modelo aparece no filtro quando algum a recebe (sem provedor, vale o catálogo). */
const recebeImagem = (m: ModeloDaLista) => (m.servidoPor.length ? m.servidoPor.some((p) => p.anexos.imagem.length > 0) : m.capacidades.includes('vision'));

/** O ícone de cada capacidade; o nome dela mora no dicionário. */
const ICONE_DA_CAPACIDADE = { tools: 'wrench', vision: 'image', reasoning: 'sparkles' } as const;
type Capacidade = keyof typeof ICONE_DA_CAPACIDADE;
const CAPACIDADES = Object.keys(ICONE_DA_CAPACIDADE) as Capacidade[];

type Servido = ModeloDaLista['servidoPor'];

function Servidores({ lista }: { lista: Servido }) {
  const t = useTextos(textosDosModelos);
  if (!lista.length) return <span className="t-faint t-sm">{t.catalogo.semProvedor}</span>;
  return (
    <div className="served-list">
      {lista.map((p) => {
        const selo = seloDoProvedor({ id: p.id, nome: p.nome });
        return (
          <span key={p.id} className="served" title={t.catalogo.atendendo(p.nome, p.atendendo, p.total)}>
            <span className="mono-badge mono-badge--sm" style={{ ['--h' as string]: selo.cor }} aria-hidden="true">
              {selo.sigla}
            </span>
            <span className="t-xs">
              {p.atendendo}/{p.total}
            </span>
            <IconesDeAnexo anexos={p.anexos} />
          </span>
        );
      })}
    </div>
  );
}

function DialogoDoModelo({ modelo, aoFechar }: { modelo: ModeloDaLista | null; aoFechar: () => void }) {
  const t = useTextos(textosDosModelos);
  const c = useTextos(textosComuns);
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
      capacidades: CAPACIDADES.filter((cap) => fd.get(`cap-${cap}`) === 'on'),
    }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: t.dialogo.salvo, mensagem: rico(t.dialogo.salvoTexto(modelo.id)) });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={modelo !== null} aoFechar={aoFechar} rotuloId="dlg-modelo">
      {modelo ? (
        <form noValidate onSubmit={salvar} className="dlg__form">
          <header className="dlg__head">
            <div className="grow">
              <h2 id="dlg-modelo">{rico(t.dialogo.titulo(modelo.id))}</h2>
              <p>{t.dialogo.texto}</p>
            </div>
            <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={aoFechar}>
              <Icone nome="x" />
            </button>
          </header>
          <div className="dlg__body">
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="m-nome">
                  {t.dialogo.nomeDeExibicao} <span className="field__req">*</span>
                </label>
                <input className="input" id="m-nome" name="nome" required maxLength={80} defaultValue={modelo.nome} />
              </div>
              <div className="field">
                <label htmlFor="m-entrada">
                  {t.dialogo.entrada} <span className="field__req">*</span>
                </label>
                <input className="input" id="m-entrada" name="entrada" type="number" min={0} max={10000} step="0.0001" inputMode="decimal" required defaultValue={modelo.precoEntrada} />
              </div>
              <div className="field">
                <label htmlFor="m-saida">
                  {t.dialogo.saida} <span className="field__req">*</span>
                </label>
                <input className="input" id="m-saida" name="saida" type="number" min={0} max={10000} step="0.0001" inputMode="decimal" required defaultValue={modelo.precoSaida} />
              </div>
              <div className="field">
                <label htmlFor="m-contexto">
                  {t.dialogo.contexto} <span className="field__req">*</span>
                </label>
                <input className="input" id="m-contexto" name="contexto" type="number" min={1000} max={10000000} step={1} required defaultValue={modelo.contexto} />
                <span className="field__hint">{t.dialogo.contextoDica}</span>
              </div>
              <fieldset className="field">
                <legend className="field__label">{t.dialogo.capacidades}</legend>
                <div className="stack-2">
                  {CAPACIDADES.map((cap) => (
                    <label key={cap} className="check">
                      <input type="checkbox" name={`cap-${cap}`} defaultChecked={modelo.capacidades.includes(cap)} />
                      {t.catalogo.capacidade[cap]}
                    </label>
                  ))}
                </div>
                <span className="field__hint">{t.dialogo.visaoDica}</span>
              </fieldset>
            </div>
          </div>
          <footer className="dlg__foot">
            <button type="button" className="btn" onClick={aoFechar}>
              {c.cancelar}
            </button>
            <button type="submit" className="btn btn--primary" disabled={enviando}>
              <Icone nome="check" />
              {enviando ? c.salvando : t.dialogo.salvar}
            </button>
          </footer>
        </form>
      ) : null}
    </Dialogo>
  );
}

export function TabelaDoCatalogo({ modelos, semPreco, podeEditar }: { modelos: ModeloDaLista[]; semPreco: Array<{ id: string; servidoPor: Servido }>; podeEditar: boolean }) {
  const t = useTextos(textosDosModelos);
  const c = useTextos(textosComuns);
  const { dinheiro, plural, tokens } = useFormato();
  const roteador = useRouter();
  const { mostrar } = useResultado();
  const [busca, setBusca] = useState('');
  const [familia, setFamilia] = useState('');
  const [soVisao, setSoVisao] = useState(false);
  const [editando, setEditando] = useState<ModeloDaLista | null>(null);
  const [completando, setCompletando] = useState(false);
  const familias = useMemo(() => [...new Set(modelos.map((m) => m.familia))], [modelos]);
  const q = busca.trim().toLowerCase();
  const lista = modelos.filter((m) => (!q || `${m.id} ${m.nome}`.toLowerCase().includes(q)) && (!familia || m.familia === familia) && (!soVisao || recebeImagem(m)));

  async function completar() {
    setCompletando(true);
    const r = await tentar(() => acaoCompletarCatalogo());
    setCompletando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.completar.naoFoiPossivel, mensagem: r.mensagem });
    const { criados, semPreco: faltam } = r.dados;
    mostrar({
      ok: true,
      titulo: criados.length ? t.completar.titulo(plural(criados.length, ...t.completar.entraram)) : t.completar.jaCompleto,
      mensagem: (
        <>
          {criados.length ? (
            <>
              {rico(t.completar.criados(criados.join(', ')))}
              {' '}
            </>
          ) : null}
          {faltam.length ? t.completar.faltamPreco(plural(faltam.length, ...t.completar.continuam)) : t.completar.tudoComPreco}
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
          <span className="sr-only">{t.catalogo.buscarModelo}</span>
          <input className="input" placeholder={t.catalogo.buscarModelo} value={busca} onChange={(e) => setBusca(e.currentTarget.value)} />
        </label>
        <Seletor rotulo={t.catalogo.familia} valor={familia} aoMudar={setFamilia} opcoes={[{ valor: '', rotulo: t.catalogo.todasAsFamilias }, ...opcoesSimples(familias)]} />
        <label className="check">
          <input type="checkbox" checked={soVisao} onChange={(e) => setSoVisao(e.currentTarget.checked)} />
          {t.catalogo.soComVisao}
        </label>
      </div>
      <p className="t-xs t-faint">{t.catalogo.legendaDosAnexos}</p>
      <section className="card">
        {lista.length ? (
          <div className="card__body card__body--flush table-wrap">
            <table className="table table--modelos">
              <thead>
                <tr>
                  <th>{t.catalogo.colunas.modelo}</th>
                  <th>{t.catalogo.colunas.familia}</th>
                  <th className="num">{t.catalogo.colunas.contexto}</th>
                  <th className="num">{t.catalogo.colunas.entrada}</th>
                  <th className="num">{t.catalogo.colunas.saida}</th>
                  <th>{t.catalogo.colunas.capacidades}</th>
                  <th>{t.catalogo.colunas.servidoPor}</th>
                  {podeEditar ? (
                    <th>
                      <span className="sr-only">{c.acoes}</span>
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
                    <td className="num">{m.precoEntrada ? dinheiro(m.precoEntrada) : t.catalogo.gratis}</td>
                    <td className="num">{m.precoSaida ? dinheiro(m.precoSaida) : t.catalogo.gratis}</td>
                    <td>
                      <div className="chip-list">
                        {m.capacidades
                          .filter((cap): cap is Capacidade => cap !== 'vision' && Object.hasOwn(ICONE_DA_CAPACIDADE, cap))
                          .map((cap) => (
                            <span key={cap} className="badge" title={t.catalogo.capacidade[cap]}>
                              <Icone nome={ICONE_DA_CAPACIDADE[cap]} />
                              {t.catalogo.capacidade[cap]}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td>
                      <Servidores lista={m.servidoPor} />
                    </td>
                    {podeEditar ? (
                      <td className="min">
                        <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.catalogo.editar(m.id)} onClick={() => setEditando(m)}>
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
            <Vazio icone="search" titulo={modelos.length ? t.catalogo.nenhumEncontrado.titulo : t.catalogo.vazio.titulo} texto={modelos.length ? t.catalogo.nenhumEncontrado.texto : t.catalogo.vazio.texto} />
          </div>
        )}
        {semPreco.length || podeEditar ? (
          <div className="card__foot">
            <Icone nome="info" />
            <span className="grow">
              {semPreco.length ? (
                <>
                  {t.catalogo.foraDoCatalogo(plural(semPreco.length, ...t.catalogo.semPrecoPar))}{' '}
                  <span className="t-mono">{semPreco.map((m) => m.id).join(', ')}</span>. {t.catalogo.custoSemPreco}
                </>
              ) : (
                t.catalogo.tudoNoCatalogo
              )}
            </span>
            {podeEditar ? (
              <button type="button" className="btn btn--sm" onClick={completar} disabled={completando}>
                <Icone nome="refresh" />
                {completando ? t.completar.completando : t.completar.botao}
              </button>
            ) : null}
          </div>
        ) : null}
      </section>
      {podeEditar ? <DialogoDoModelo key={editando?.id ?? 'nenhum'} modelo={editando} aoFechar={() => setEditando(null)} /> : null}
    </div>
  );
}
