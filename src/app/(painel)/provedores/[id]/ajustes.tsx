'use client';
// Ajustes do provedor: como escolher a conta, quais modelos ele serve e quando desistir de uma conta. Um formulário só,
// salvo de uma vez (resposta num modal), para nunca ficar metade gravada.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Icone } from '@/components/icone';
import { Interruptor } from '@/components/pecas';
import { useResultado } from '@/components/resultado';
import { tokens } from '@/lib/formato';
import { ESTRATEGIA } from '@/lib/rotulos';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import { acaoAjustarProvedor } from '../acoes';

export function AjustesDoProvedor({ provedor, podeEditar }: { provedor: DetalheDoProvedor; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [estrategia, setEstrategia] = useState(provedor.estrategia);
  const [modelos, setModelos] = useState(provedor.modelos);
  const [novo, setNovo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ligados = modelos.filter((m) => m.ligado).length;

  function acrescentar() {
    const id = novo.trim();
    if (!id) return;
    setModelos((atual) => (atual.some((m) => m.id === id) ? atual.map((m) => (m.id === id ? { ...m, ligado: true } : m)) : [...atual, { id, nome: id, contexto: null, visao: false, ligado: true }]));
    setNovo('');
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    setEnviando(true);
    const r = await acaoAjustarProvedor(provedor.id, {
      estrategia,
      sticky: fd.get('sticky') === 'on',
      autoRoute: fd.get('autoRoute') === 'on',
      timeoutS: Number(fd.get('timeoutS')),
      retries: Number(fd.get('retries')),
      modelos: modelos.filter((m) => m.ligado).map((m) => m.id),
    });
    setEnviando(false);
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    mostrar({ ok: true, titulo: 'Ajustes salvos', mensagem: `${ESTRATEGIA[estrategia].rotulo}, ${ligados} modelo(s) ligado(s) e tempo limite de ${fd.get('timeoutS')} s para ${provedor.nome}. Valem a partir da próxima requisição.` });
    roteador.refresh();
  }

  return (
    <form noValidate onSubmit={salvar} className="stack-4">
      <fieldset disabled={!podeEditar} className="grid-3 provider-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Como escolher a conta</h2>
              <p>
                Vale para pedidos com <code>{provedor.id}/</code> e para modelos sem prefixo.
              </p>
            </div>
          </div>
          <div className="card__body">
            <div className="field">
              <label htmlFor="p-estrategia">Estratégia</label>
              <select className="select" id="p-estrategia" value={estrategia} onChange={(e) => setEstrategia(e.currentTarget.value as typeof estrategia)}>
                {(Object.keys(ESTRATEGIA) as Array<keyof typeof ESTRATEGIA>).map((k) => (
                  <option key={k} value={k}>
                    {ESTRATEGIA[k].rotulo}
                  </option>
                ))}
              </select>
              <span className="field__hint">{ESTRATEGIA[estrategia].descricao}</span>
            </div>
            <div className="stack-2">
              <Interruptor nome="sticky" ligado={provedor.sticky} rotulo="Afinidade de sessão" dica="Mesma sessão, mesma conta: preserva o cache de prompt do provedor." />
              <Interruptor nome="autoRoute" ligado={provedor.autoRoute} rotulo="Roteamento automático" dica="Atende pedidos de modelo sem prefixo e entra em modelos virtuais." />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Modelos servidos</h2>
              <p>{ligados ? `${ligados} de ${modelos.length} ligados. Desligue o que não quer expor.` : 'Nenhum ligado: o provedor só atende pedido com o prefixo explícito.'}</p>
            </div>
          </div>
          <div className="card__body">
            {modelos.length ? (
              <ul className="model-toggles">
                {modelos.map((m) => (
                  <li key={m.id}>
                    <span className="cell-main">
                      <strong className="t-mono">{m.id}</strong>
                      <span>{[m.nome !== m.id ? m.nome : null, m.contexto ? `${tokens(m.contexto)} de contexto` : null, m.visao ? 'visão' : null].filter(Boolean).join(' · ') || 'fora do catálogo de modelos'}</span>
                    </span>
                    <label className="switch">
                      <input type="checkbox" checked={m.ligado} aria-label={`Servir ${m.id}`} onChange={(e) => {
                        const ligado = e.currentTarget.checked;
                        setModelos((atual) => atual.map((x) => (x.id === m.id ? { ...x, ligado } : x)));
                      }} />
                      <span className="switch__track" />
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-sm t-faint">Este provedor aceita qualquer modelo pelo prefixo. Acrescente os que devem entrar no automático.</p>
            )}
            <div className="row row-wrap row-end">
              <div className="field campo-largo">
                <label htmlFor="p-novo">Acrescentar modelo</label>
                <input
                  className="input input--mono"
                  id="p-novo"
                  value={novo}
                  onChange={(e) => setNovo(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      acrescentar();
                    }
                  }}
                  placeholder="id do modelo no provedor"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <button type="button" className="btn" onClick={acrescentar} disabled={!novo.trim()}>
                <Icone nome="plus" />
                Acrescentar
              </button>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>Resiliência</h2>
              <p>Quando desistir de uma conta e passar para a próxima.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="p-timeout">
                  Tempo limite (s) <span className="field__req">*</span>
                </label>
                <input className="input" id="p-timeout" name="timeoutS" type="number" min={5} max={600} step={1} required defaultValue={provedor.timeoutS} />
                <span className="field__hint">Até a resposta começar a chegar.</span>
              </div>
              <div className="field">
                <label htmlFor="p-retries">
                  Novas tentativas <span className="field__req">*</span>
                </label>
                <input className="input" id="p-retries" name="retries" type="number" min={0} max={5} step={1} required defaultValue={provedor.retries} />
                <span className="field__hint">Na mesma conta, antes de passar à próxima, quando o provedor responde erro 5xx. Tempo esgotado, limite e credencial passam direto.</span>
              </div>
            </div>
          </div>
        </section>
      </fieldset>
      {podeEditar ? (
        <div className="row row-wrap">
          <button type="submit" className="btn btn--primary push" disabled={enviando}>
            {enviando ? 'Salvando…' : 'Salvar ajustes do provedor'}
          </button>
        </div>
      ) : null}
    </form>
  );
}
