'use client';
// Ajustes do provedor: como escolher a conta, quais modelos ele serve e quando desistir de uma conta. Um formulário só,
// salvo de uma vez (resposta num modal), para nunca ficar metade gravada. As exceções são ACRESCENTAR um modelo (pelo
// campo ou pelo buscador) e REMOVER (lixeira, com "Desfazer" no aviso): gravam na hora, como o buscador da tela Modelos.
// Ligar e desligar continuam valendo ao salvar.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useTextoDosAnexos } from '@/components/anexos-do-modelo';
import { Icone } from '@/components/icone';
import { Interruptor } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { PoliticaDeCompressao } from '@/components/politica-de-compressao';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { opcoesDoMapa } from '@/components/seletor-lista';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { textosDosProvedores } from '@/i18n/provedores';
import { rico } from '@/i18n/rico';
import { contaPadraoDoTeste } from '@/lib/conta-do-teste';
import type { DetalheDoProvedor } from '@/server/painel/provedores';
import { acaoAcrescentarModelo, acaoAjustarProvedor, acaoRemoverModelo, acaoRestaurarModelo } from '../acoes';
import { BotaoDeTestar, BuscadorDeModelos, ResultadoDoTeste, SeletorDeConta, useRotuloDoServico, useTestesDeModelo } from '../buscador-de-modelos';

type ModeloDoCartao = DetalheDoProvedor['modelos'][number];

export function AjustesDoProvedor({ provedor, podeEditar }: { provedor: DetalheDoProvedor; podeEditar: boolean }) {
  const t = useTextos(textosDosProvedores).ajustes;
  const c = useTextos(textosComuns);
  const economia = useTextos(textosDaCompressao);
  const { tokens } = useFormato();
  const { ESTRATEGIA } = useRotulos();
  const rotuloDoServico = useRotuloDoServico();
  const textoDosAnexos = useTextoDosAnexos();
  const roteador = useRouter();
  const { mostrar, conferir, avisar } = useResultado();
  const [estrategia, setEstrategia] = useState(provedor.estrategia);
  const [modelos, setModelos] = useState(provedor.modelos);
  const [compressao, setCompressao] = useState(provedor.compressao);
  const [novo, setNovo] = useState('');
  const [enviando, chamar] = useEnvio();
  const [acrescentando, setAcrescentando] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const ligados = modelos.filter((m) => m.ligado).length;
  const testes = useTestesDeModelo();
  // Por qual conta o teste passa: começa na mais saudável agora (a mesma regra do servidor).
  const contas = provedor.contas.map((conta) => ({ id: conta.id, ref: `${provedor.id}@${conta.alias}`, status: conta.status }));
  const [contaDoTeste, setContaDoTeste] = useState(() => contaPadraoDoTeste(contas)?.id ?? '');
  const digitado = novo.trim();
  const testeDoDigitado = digitado ? testes.resultado(provedor.id, digitado) : null;

  function servirNaLista(id: string, nome?: string | null, contexto?: number | null, servico: ModeloDoCartao['servico'] = null) {
    setModelos((atual) =>
      atual.some((m) => m.id === id) ? atual.map((m) => (m.id === id ? { ...m, ligado: true } : m)) : [...atual, { id, nome: nome ?? id, contexto: contexto ?? null, anexos: null, ligado: true, servico }],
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
    avisar(r.dados.jaServido ? t.modelos.jaServido(digitado) : t.modelos.acrescentado(digitado));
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
    avisar(t.modelos.removido(m.id), 'info', { rotulo: t.modelos.desfazer, fazer: () => void desfazer(m, posicao, r.dados.estavaServido) });
  }

  async function desfazer(m: ModeloDoCartao, posicao: number, servir: boolean) {
    const r = await tentar(() => acaoRestaurarModelo(provedor.id, { modelo: m.id, servir }));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    setModelos((atual) => (atual.some((x) => x.id === m.id) ? atual : [...atual.slice(0, posicao), m, ...atual.slice(posicao)]));
    avisar(t.modelos.voltou(m.id));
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
      ...(compressao ? { compressao } : {}),
    }));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    mostrar({ ok: true, titulo: t.gravacao.salvos, mensagem: t.gravacao.resumo(ESTRATEGIA[estrategia].rotulo, ligados, String(fd.get('timeoutS')), provedor.nome) });
    roteador.refresh();
  }

  return (
    <form noValidate onSubmit={salvar} className="stack-4">
      <fieldset disabled={!podeEditar} className="grid-3 provider-side">
        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.escolha.titulo}</h2>
              <p>{rico(t.escolha.texto(provedor.id))}</p>
            </div>
          </div>
          <div className="card__body">
            <div className="field">
              <label htmlFor="p-estrategia">{t.escolha.estrategia}</label>
              <Seletor id="p-estrategia" valor={estrategia} aoMudar={(v) => setEstrategia(v as typeof estrategia)} opcoes={opcoesDoMapa(ESTRATEGIA)} />
              <span className="field__hint">{ESTRATEGIA[estrategia].descricao}</span>
            </div>
            <div className="stack-2">
              <Interruptor nome="sticky" ligado={provedor.sticky} rotulo={t.escolha.afinidade} dica={t.escolha.afinidadeDica} />
              <Interruptor nome="autoRoute" ligado={provedor.autoRoute} rotulo={t.escolha.automatico} dica={t.escolha.automaticoDica} />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <div className="card__title">
              <h2>{t.modelos.titulo}</h2>
              <p>{ligados ? t.modelos.ligados(ligados, modelos.length) : t.modelos.nenhumLigado}</p>
            </div>
            <BuscadorDeModelos
              escopo={{ tipo: 'provedor', provedorId: provedor.id, nome: provedor.nome }}
              podeAcrescentar={podeEditar}
              aoAcrescentar={(_, m) => servirNaLista(m.id, m.nome, m.contexto, m.servico)}
              contaInicial={contaDoTeste || null}
              rotulo={t.modelos.buscar}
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
                        <span>
                          {[[m.nome !== m.id ? m.nome : null, m.servico ? rotuloDoServico[m.servico] : null, m.contexto ? t.modelos.contexto(tokens(m.contexto)) : null].filter(Boolean).join(' · ') || t.modelos.foraDoCatalogo, m.anexos ? textoDosAnexos(m.anexos) : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <span className="model-toggles__acoes">
                        <BotaoDeTestar modelo={m.id} servico={m.servico} testando={testes.testando(provedor.id, m.id)} semConta={!contas.length} aoTestar={() => testar(m.id)} />
                        <label className="switch">
                          <input type="checkbox" checked={m.ligado} aria-label={t.modelos.servir(m.id)} onChange={(e) => {
                            const ligado = e.currentTarget.checked;
                            setModelos((atual) => atual.map((x) => (x.id === m.id ? { ...x, ligado } : x)));
                          }} />
                          <span className="switch__track" />
                        </label>
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon btn--sm"
                          aria-label={t.modelos.remover(m.id)}
                          title={t.modelos.removerTitulo}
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
              <p className="t-sm t-faint">{t.modelos.vazio}</p>
            )}
            <div className="stack-2">
              <div className="row row-wrap row-end">
                <div className="field campo-largo">
                  <label htmlFor="p-novo">{t.modelos.acrescentarModelo}</label>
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
                    placeholder={t.modelos.idDoModelo}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <BotaoDeTestar modelo={digitado || t.modelos.modeloDigitado} testando={digitado ? testes.testando(provedor.id, digitado) : false} semConta={!contas.length} desligado={!digitado || /\s/.test(digitado)} grande aoTestar={() => testar(digitado)} />
                <button type="button" className="btn" onClick={() => void acrescentar()} disabled={!digitado || acrescentando}>
                  <Icone nome="plus" />
                  {acrescentando ? t.modelos.acrescentando : t.modelos.acrescentar}
                </button>
              </div>
              {testeDoDigitado ? <ResultadoDoTeste teste={testeDoDigitado} /> : null}
              <p className="t-xs t-faint">{t.modelos.nota}</p>
            </div>
          </div>
        </section>

        <div className="stack">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.resiliencia.titulo}</h2>
                <p>{t.resiliencia.texto}</p>
              </div>
            </div>
            <div className="card__body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="p-timeout">
                    {t.resiliencia.tempoLimite} <span className="field__req">*</span>
                  </label>
                  <input className="input" id="p-timeout" name="timeoutS" type="number" min={TEMPO_LIMITE_S.min} max={TEMPO_LIMITE_S.max} step={1} required defaultValue={provedor.timeoutS} />
                  <span className="field__hint">{t.resiliencia.tempoLimiteDica}</span>
                </div>
                <div className="field">
                  <label htmlFor="p-retries">
                    {t.resiliencia.tentativas} <span className="field__req">*</span>
                  </label>
                  <input className="input" id="p-retries" name="retries" type="number" min={0} max={5} step={1} required defaultValue={provedor.retries} />
                  <span className="field__hint">{t.resiliencia.tentativasDica}</span>
                </div>
              </div>
            </div>
          </section>

          {compressao ? (
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{economia.cartao.titulo}</h2>
                  <p>{economia.cartao.provedor}</p>
                </div>
              </div>
              <div className="card__body">
                <PoliticaDeCompressao id="p-ec" nivel="provedor" valor={compressao} aoMudar={setCompressao} instancia={provedor.compressaoDaInstancia} desabilitado={!podeEditar} />
              </div>
            </section>
          ) : null}
        </div>
      </fieldset>
      {podeEditar ? (
        <div className="row row-wrap">
          <button type="submit" className="btn btn--primary push" disabled={enviando}>
            {enviando ? c.salvando : t.gravacao.salvar}
          </button>
        </div>
      ) : null}
    </form>
  );
}
