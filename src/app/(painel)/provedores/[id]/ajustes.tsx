'use client';
// Ajustes do provedor: como escolher a conta, quais modelos ele serve e quando desistir de uma conta. Um formulário só,
// salvo de uma vez (resposta num modal), para nunca ficar metade gravada. As exceções são ACRESCENTAR um modelo (pelo
// campo ou pelo buscador) e REMOVER (lixeira, com "Desfazer" no aviso): gravam na hora, como o buscador da tela Modelos.
// Ligar e desligar continuam valendo ao salvar.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Icone } from '@/components/icone';
import { Interruptor } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import { tokens } from '@/lib/formato';
import { ESTRATEGIA } from '@/lib/rotulos';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import { acaoAcrescentarModelo, acaoAjustarProvedor, acaoRemoverModelo, acaoRestaurarModelo } from '../acoes';
import { BotaoDeTestar, BuscadorDeModelos, ResultadoDoTeste, ROTULO_DO_SERVICO, SeletorDeConta, useTestesDeModelo } from '../buscador-de-modelos';
import { NOTA_DO_ACRESCENTAR } from './textos';

type ModeloDoCartao = DetalheDoProvedor['modelos'][number];

export function AjustesDoProvedor({ provedor, podeEditar }: { provedor: DetalheDoProvedor; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar, conferir, avisar } = useResultado();
  const [estrategia, setEstrategia] = useState(provedor.estrategia);
  const [modelos, setModelos] = useState(provedor.modelos);
  const [novo, setNovo] = useState('');
  const [enviando, chamar] = useEnvio();
  const [acrescentando, setAcrescentando] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const ligados = modelos.filter((m) => m.ligado).length;
  const testes = useTestesDeModelo();
  // Por qual conta o teste passa: começa na mais saudável agora (a mesma regra do servidor).
  const contas = provedor.contas.map((c) => ({ id: c.id, ref: `${provedor.id}@${c.alias}`, status: c.status }));
  const [contaDoTeste, setContaDoTeste] = useState(() => contaPadraoDoTeste(contas)?.id ?? '');
  const digitado = novo.trim();
  const testeDoDigitado = digitado ? testes.resultado(provedor.id, digitado) : null;

  function servirNaLista(id: string, nome?: string | null, contexto?: number | null, servico: ModeloDoCartao['servico'] = null) {
    setModelos((atual) =>
      atual.some((m) => m.id === id) ? atual.map((m) => (m.id === id ? { ...m, ligado: true } : m)) : [...atual, { id, nome: nome ?? id, contexto: contexto ?? null, visao: false, ligado: true, servico }],
    );
  }

  async function acrescentar() {
    if (!digitado || acrescentando) return;
    setAcrescentando(true);
    const r = await tentar(() => acaoAcrescentarModelo(provedor.id, { modelo: digitado }));
    setAcrescentando(false);
    if (!r.ok) return avisar(r.mensagem, 'stop');
    servirNaLista(digitado);
    setNovo('');
    avisar(r.dados.jaServido ? `${digitado} já estava servido.` : `${digitado} acrescentado: já vale para as próximas requisições.`);
  }

  /** Lixeira: tira do provedor na hora e some do cartão; o aviso traz "Desfazer", que devolve como estava. */
  async function remover(m: ModeloDoCartao) {
    if (removendo) return;
    const posicao = modelos.findIndex((x) => x.id === m.id);
    setRemovendo(m.id);
    const r = await tentar(() => acaoRemoverModelo(provedor.id, { modelo: m.id }));
    setRemovendo(null);
    if (!r.ok) return avisar(r.mensagem, 'stop');
    setModelos((atual) => atual.filter((x) => x.id !== m.id));
    avisar(`${m.id} removido deste provedor.`, 'info', { rotulo: 'Desfazer', fazer: () => void desfazer(m, posicao, r.dados.estavaServido) });
  }

  async function desfazer(m: ModeloDoCartao, posicao: number, servir: boolean) {
    const r = await tentar(() => acaoRestaurarModelo(provedor.id, { modelo: m.id, servir }));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    setModelos((atual) => (atual.some((x) => x.id === m.id) ? atual : [...atual.slice(0, posicao), m, ...atual.slice(posicao)]));
    avisar(`${m.id} voltou para o provedor.`);
  }

  function testar(modelo: string) {
    void testes.testar(provedor.id, modelo, contaDoTeste || null);
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const r = await chamar(async () => await acaoAjustarProvedor(provedor.id, {
      estrategia,
      sticky: fd.get('sticky') === 'on',
      autoRoute: fd.get('autoRoute') === 'on',
      timeoutS: Number(fd.get('timeoutS')),
      retries: Number(fd.get('retries')),
      modelos: modelos.filter((m) => m.ligado).map((m) => m.id),
    }));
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
            <BuscadorDeModelos
              escopo={{ tipo: 'provedor', provedorId: provedor.id, nome: provedor.nome }}
              podeAcrescentar={podeEditar}
              aoAcrescentar={(_, m) => servirNaLista(m.id, m.nome, m.contexto, m.servico)}
              contaInicial={contaDoTeste || null}
              rotulo="Buscar"
              classeDoBotao="btn btn--sm"
            />
          </div>
          <div className="card__body">
            {contas.length > 1 ? <SeletorDeConta id="p-conta-teste" contas={contas} valor={contaDoTeste} aoMudar={setContaDoTeste} /> : null}
            {modelos.length ? (
              <ul className="model-toggles">
                {modelos.map((m) => {
                  const teste = testes.resultado(provedor.id, m.id);
                  return (
                    <li key={m.id}>
                      <span className="cell-main">
                        <strong className="t-mono">{m.id}</strong>
                        <span>{[m.nome !== m.id ? m.nome : null, m.servico ? ROTULO_DO_SERVICO[m.servico] : null, m.contexto ? `${tokens(m.contexto)} de contexto` : null, m.visao ? 'visão' : null].filter(Boolean).join(' · ') || 'fora do catálogo de modelos'}</span>
                      </span>
                      <span className="model-toggles__acoes">
                        <BotaoDeTestar modelo={m.id} servico={m.servico} testando={testes.testando(provedor.id, m.id)} semConta={!contas.length} aoTestar={() => testar(m.id)} />
                        <label className="switch">
                          <input type="checkbox" checked={m.ligado} aria-label={`Servir ${m.id}`} onChange={(e) => {
                            const ligado = e.currentTarget.checked;
                            setModelos((atual) => atual.map((x) => (x.id === m.id ? { ...x, ligado } : x)));
                          }} />
                          <span className="switch__track" />
                        </label>
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon btn--sm"
                          aria-label={`Remover ${m.id} deste provedor`}
                          title="Remover deste provedor"
                          disabled={removendo === m.id}
                          onClick={() => void remover(m)}
                        >
                          <Icone nome="trash" />
                        </button>
                      </span>
                      {teste ? <ResultadoDoTeste teste={teste} /> : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="t-sm t-faint">Este provedor aceita qualquer modelo pelo prefixo. Busque ou digite os que devem entrar no automático.</p>
            )}
            <div className="stack-2">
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
                        void acrescentar();
                      }
                    }}
                    placeholder="id do modelo no provedor"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <BotaoDeTestar modelo={digitado || 'o modelo digitado'} testando={digitado ? testes.testando(provedor.id, digitado) : false} semConta={!contas.length} desligado={!digitado || /\s/.test(digitado)} grande aoTestar={() => testar(digitado)} />
                <button type="button" className="btn" onClick={() => void acrescentar()} disabled={!digitado || acrescentando}>
                  <Icone nome="plus" />
                  {acrescentando ? 'Acrescentando…' : 'Acrescentar'}
                </button>
              </div>
              {testeDoDigitado ? <ResultadoDoTeste teste={testeDoDigitado} /> : null}
              <p className="t-xs t-faint">{NOTA_DO_ACRESCENTAR}</p>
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
                <input className="input" id="p-timeout" name="timeoutS" type="number" min={TEMPO_LIMITE_S.min} max={TEMPO_LIMITE_S.max} step={1} required defaultValue={provedor.timeoutS} />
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
