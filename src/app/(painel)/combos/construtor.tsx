'use client';
// Construtor de combo: a linha de estágios de cima para baixo. O pedido entra no estágio 1; cada portão diz por que
// motivo desce para o próximo. A prévia conta, por estágio, as contas que servem o modelo e as que atendem agora (o
// mesmo critério do servidor, que recusa estágio sem conta válida).
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { BlocoDeCodigo } from '@/components/copiar';
import { Icone } from '@/components/icone';
import { CabecalhoDaPagina, Interruptor, Lampada, Selo, Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { PoliticaDeCompressao } from '@/components/politica-de-compressao';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesDoMapa, type FontesDeModelo } from '@/components/seletor-lista';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosDosCombos } from '@/i18n/combos';
import { textosComuns } from '@/i18n/comum';
import { textosDaCompressao } from '@/i18n/compressao';
import { rico } from '@/i18n/rico';
import { seloDoProvedor } from '@/lib/selos';
import type { DadosDoConstrutor, EstagioDoCombo, FormularioDoCombo } from '@/server/painel/combos';
import { acaoCriarCombo, acaoEditarCombo, acaoExcluirCombo } from './acoes';
import { leitorDoConstrutor, type Ajuste, type Alvo } from './alvo';

/** `ajuste`: o alvo que mudou sozinho ao trocar o modelo, para a linha avisar. Só da tela: não vai ao servidor. */
type Estagio = EstagioDoCombo & { chave: number; ajuste?: Ajuste | null };

const TIPOS_DE_ALVO: Array<Alvo['type']> = ['pool', 'accounts', 'provider'];
const ATENDENDO = new Set(['ok', 'warn']);

export function ConstrutorDeCombo({
  dados,
  inicial,
  chavesQueUsam,
  podeEditar,
}: {
  dados: DadosDoConstrutor;
  inicial: FormularioDoCombo | null;
  chavesQueUsam: string[];
  podeEditar: boolean;
}) {
  const cabecalhos = useTextos(textosDosCabecalhos);
  const t = useTextos(textosDosCombos);
  const c = useTextos(textosComuns);
  const economia = useTextos(textosDaCompressao);
  const { plural } = useFormato();
  const { ESTADO_DA_CONTA, ESTRATEGIA, PORTAO } = useRotulos();
  const PORTOES = Object.keys(PORTAO) as Array<keyof typeof PORTAO>;
  const roteador = useRouter();
  const { mostrar, conferir, confirmar, avisar } = useResultado();
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [ativo, setAtivo] = useState(inicial?.ativo ?? true);
  const [compressao, setCompressao] = useState<FormularioDoCombo['compressao']>(inicial?.compressao ?? { modo: 'herdar', perfil: 'herdar', concisa: 'herdar' });
  const [enviando, chamar] = useEnvio();
  // Cada modelo com o nome do catálogo e os provedores que o listam: é o que ajuda a escolher.
  const fontesDeModelo = useMemo<FontesDeModelo>(
    () => ({
      modelos: dados.modelos.map((m) => ({
        id: m.id,
        nome: m.nome,
        descricao: dados.provedores
          .filter((p) => p.modelos.includes(m.id))
          .map((p) => p.nome)
          .join(', '),
      })),
    }),
    [dados],
  );

  // Quem serve o quê, e para onde o alvo vai quando o modelo muda: a parte pura, em `alvo.ts`.
  const leitor = useMemo(() => leitorDoConstrutor(dados), [dados]);
  const { contas, serve, servem } = leitor;
  const validas = (e: Pick<EstagioDoCombo, 'modelo' | 'alvo'>) => leitor.validas(e.alvo, e.modelo);

  const primeiro = (): EstagioDoCombo => ({
    modelo: '',
    alvo: dados.pools[0] ? { type: 'pool', id: dados.pools[0].id } : { type: 'provider', id: dados.provedores[0]?.id ?? '' },
    estrategia: 'quota',
    avancaEm: ['quota', '5xx', 'timeout'],
    timeoutS: 90,
    tentativas: 2,
    sticky: true,
  });
  // A chave de cada estágio vira `id`, `htmlFor` e `name` dos campos. As iniciais saem da posição (iguais no servidor e
  // no navegador: um contador de módulo seguia contando entre requisições no servidor e recomeçava do 1 no navegador);
  // as novas, de um contador desta tela, lido SÓ dentro de evento.
  const [estagios, setEstagios] = useState<Estagio[]>(() => (inicial?.estagios.length ? inicial.estagios : [primeiro()]).map((e, i) => ({ ...e, chave: i + 1 })));
  const proximaChave = useRef(estagios.length + 1);
  const comChave = (e: Omit<Estagio, 'chave'>): Estagio => ({ ...e, chave: proximaChave.current++ });

  // `mudanca` roda DEPOIS do evento (o React a guarda e executa no render quando já há atualização pendente): tudo que
  // vem do evento (`ev.currentTarget.value`) precisa ser lido antes, numa constante. Lido lá dentro, é `null`.
  const mudar = (chave: number, mudanca: (e: Estagio) => Estagio) => setEstagios((atual) => atual.map((e) => (e.chave === chave ? mudanca(e) : e)));

  // Trocar o modelo leva o alvo junto quando ele fica sem conta que sirva, seja qual for o tipo, e a linha avisa.
  function trocarModelo(e: Estagio, modelo: string): Estagio {
    return { ...e, modelo, ...leitor.alvoParaOModelo(e.alvo, modelo) };
  }

  function trocarTipoDoAlvo(e: Estagio, tipo: Alvo['type']): Estagio {
    return tipo === e.alvo.type ? e : { ...e, alvo: leitor.alvoDoTipo(tipo, e.alvo, e.modelo), ajuste: null };
  }

  /** Alvo escolhido à mão: o aviso do ajuste automático já não vale. */
  const trocarAlvo = (chave: number, alvo: Alvo) => mudar(chave, (x) => ({ ...x, alvo, ajuste: null }));

  function adicionar() {
    // O caso comum é a reserva do mesmo modelo: o estágio nasce com o modelo do último e o próximo provedor que o serve.
    const novo = comChave({ ...leitor.proximoEstagio(estagios), estrategia: 'priority', avancaEm: ['quota', '5xx', 'timeout'], timeoutS: 60, tentativas: 1, sticky: false });
    setEstagios((atual) => {
      const ultimo = atual[atual.length - 1];
      const ajustados = ultimo && !ultimo.avancaEm.length ? atual.map((e) => (e === ultimo ? { ...e, avancaEm: ['quota', '5xx'] as EstagioDoCombo['avancaEm'] } : e)) : atual;
      return [...ajustados, novo];
    });
  }

  function avisoDoAjuste({ de, para }: Ajuste, modelo: string) {
    const a = t.alvo.ajuste;
    const origem = de.type === 'pool' ? a.origemPool(leitor.pool(de.id)?.nome ?? de.id) : de.type === 'provider' ? a.origemProvedor(leitor.provedor(de.id)?.nome ?? de.id) : a.origemContas;
    const destino = para.type === 'pool' ? a.destinoPool(leitor.pool(para.id)?.nome ?? para.id) : para.type === 'provider' ? a.destinoProvedor(leitor.provedor(para.id)?.nome ?? para.id) : a.destinoContas(contas.get(para.ids[0] ?? '')?.provedorNome ?? a.quemServe);
    return (
      <>
        {origem} <code>{modelo}</code>
        {a.depois(destino)}
      </>
    );
  }

  function duplicar(e: Estagio, i: number) {
    const copia = comChave({ ...e, ajuste: null });
    setEstagios((atual) => [...atual.slice(0, i + 1), copia, ...atual.slice(i + 1)]);
  }

  function mover(i: number, d: -1 | 1) {
    setEstagios((atual) => {
      const novo = [...atual];
      [novo[i], novo[i + d]] = [novo[i + d]!, novo[i]!];
      return novo;
    });
  }

  async function salvar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!conferir(ev.currentTarget)) return;
    const sem = estagios.map((e, i) => ({ e, i })).filter(({ e }) => !validas(e).length);
    if (sem.length) {
      return mostrar({
        ok: false,
        titulo: t.gravacao.semContaValida,
        mensagem: t.gravacao.semContaValidaTexto(sem.length, sem.map((x) => x.i + 1).join(', ')),
        itens: sem.map((x) => ({ rotulo: `${t.estagio.titulo(x.i + 1)} · ${x.e.modelo}`, elemento: document.getElementById(`modelo-${x.e.chave}`) ?? undefined })),
      });
    }
    const corpo: FormularioDoCombo = { nome: nome.trim(), descricao: descricao.trim(), ativo, compressao, estagios: estagios.map((e) => ({ modelo: e.modelo, alvo: e.alvo, estrategia: e.estrategia, avancaEm: e.avancaEm, timeoutS: e.timeoutS, tentativas: e.tentativas, sticky: e.sticky })) };
    const r = await chamar(async () => inicial ? await acaoEditarCombo(inicial.nome, corpo) : await acaoCriarCombo(corpo));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelSalvar, mensagem: r.mensagem });
    mostrar({
      ok: true,
      titulo: inicial ? t.gravacao.salvo : t.gravacao.criado,
      mensagem: rico((inicial ? t.gravacao.resumoSalvo : t.gravacao.resumoCriado)(r.dados.id, plural(estagios.length, ...c.plural.estagio))),
    });
    if (!inicial || r.dados.id !== inicial.nome) roteador.replace(`/combos/${encodeURIComponent(r.dados.id)}`);
    roteador.refresh();
  }

  async function excluir() {
    if (!inicial) return;
    const sim = await confirmar({
      titulo: t.exclusao.pergunta(inicial.nome),
      mensagem: chavesQueUsam.length ? t.exclusao.emChaves(plural(chavesQueUsam.length, ...c.plural.chave), chavesQueUsam.join(', ')) : t.exclusao.semChaves,
      rotulo: t.exclusao.botao,
      perigo: true,
      digitar: inicial.nome,
    });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirCombo(inicial.nome));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? c.naoFoiPossivelExcluir, mensagem: r.mensagem });
    avisar(t.exclusao.excluido(inicial.nome));
    roteador.push('/combos');
  }

  if (!dados.provedores.length) {
    return <Vazio icone="plug" titulo={t.semProvedor.titulo} texto={t.semProvedor.texto} />;
  }

  const nomeMostrado = nome.trim() || t.comoChamar.nomeEmBranco;

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.combo}
        titulo={inicial ? t.titulo(inicial.nome) : cabecalhos.combo.titulo}
        acoes={
          podeEditar ? (
            <button className="btn btn--primary" form="combo-form" type="submit" disabled={enviando}>
              <Icone nome="check" />
              {enviando ? c.salvando : t.salvar}
            </button>
          ) : undefined
        }
      />
      <form className="grid-main-side" id="combo-form" noValidate onSubmit={salvar}>
        <fieldset disabled={!podeEditar} className="contents">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>{t.linhaDeEstagios.titulo}</h2>
                <p>{t.linhaDeEstagios.texto}</p>
              </div>
            </div>
            <div className="card__body">
              <div className="line-entry">
                <span className="line-entry__dot" aria-hidden="true" />
                <span className="t-label">{t.linhaDeEstagios.pedidoChega}</span>
                <code>{`"model": "${nomeMostrado}"`}</code>
              </div>
              <ol className="stages">
                {estagios.map((e, i) => {
                  const vivas = validas(e);
                  const quemServe = servem(e.modelo);
                  return (
                    <li key={e.chave} className="stage">
                      <span className="stage__station" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="stage__card">
                        <div className="stage__head">
                          <span className="t-label">{t.estagio.titulo(i + 1)}</span>
                          <div className="stage__tools">
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.estagio.subir(i + 1)} disabled={i === 0} onClick={() => mover(i, -1)}>
                              <Icone nome="chevron-up" />
                            </button>
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.estagio.descer(i + 1)} disabled={i === estagios.length - 1} onClick={() => mover(i, 1)}>
                              <Icone nome="chevron-down" />
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--icon btn--sm"
                              aria-label={t.estagio.duplicar(i + 1)}
                              disabled={estagios.length >= 8}
                              onClick={() => duplicar(e, i)}
                            >
                              <Icone nome="copy" />
                            </button>
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={t.estagio.remover(i + 1)} disabled={estagios.length === 1} onClick={() => setEstagios((atual) => atual.filter((x) => x.chave !== e.chave))}>
                              <Icone nome="trash" />
                            </button>
                          </div>
                        </div>
                        <div className="form">
                          <div className="field">
                            <label htmlFor={`modelo-${e.chave}`}>
                              {t.estagio.modelo} <span className="field__req">*</span>
                            </label>
                            <SeletorDeModelo id={`modelo-${e.chave}`} obrigatorio valor={e.modelo} aoMudar={(modelo) => mudar(e.chave, (x) => trocarModelo(x, modelo))} fontes={fontesDeModelo} />
                          </div>
                          <fieldset className="field">
                            <legend className="field__label">{t.estagio.contasQueAtendem}</legend>
                            <div className="seg" role="radiogroup" aria-label={t.estagio.alvoDoEstagio(i + 1)}>
                              {TIPOS_DE_ALVO.map((tipo) => (
                                <label key={tipo}>
                                  <input type="radio" name={`alvo-${e.chave}`} checked={e.alvo.type === tipo} disabled={tipo === 'pool' && !dados.pools.length} onChange={() => mudar(e.chave, (x) => trocarTipoDoAlvo(x, tipo))} />
                                  {t.alvo.tipo[tipo]}
                                </label>
                              ))}
                            </div>
                            {e.alvo.type === 'pool' ? (
                              <Seletor
                                rotulo={t.alvo.pool}
                                valor={e.alvo.id}
                                aoMudar={(id) => trocarAlvo(e.chave, { type: 'pool', id })}
                                opcoes={dados.pools.map((p) => {
                                  const servindo = leitor.validas({ type: 'pool', id: p.id }, e.modelo).length;
                                  return {
                                    valor: p.id,
                                    rotulo: p.nome,
                                    descricao: e.modelo ? t.alvo.servem(servindo, plural(p.membros.length, ...c.plural.conta)) : plural(p.membros.length, ...c.plural.conta),
                                    indisponivel: p.membros.length === 0 ? t.alvo.poolSemContas : Boolean(e.modelo) && servindo === 0 && t.alvo.nenhumaServe,
                                  };
                                })}
                              />
                            ) : e.alvo.type === 'provider' ? (
                              <Seletor
                                rotulo={t.alvo.provedor}
                                valor={e.alvo.id}
                                aoMudar={(id) => trocarAlvo(e.chave, { type: 'provider', id })}
                                opcoes={dados.provedores.map((p) => ({
                                  valor: p.id,
                                  rotulo: p.nome,
                                  descricao: plural(p.contas.length, ...c.plural.conta),
                                  indisponivel: Boolean(e.modelo) && !serve(p.id, e.modelo) ? t.alvo.naoServe : p.contas.length === 0 && t.alvo.semContaConectada,
                                }))}
                              />
                            ) : (
                              <div className="acc-picker acc-picker--compact">
                                {quemServe.length ? (
                                  quemServe.map((p) => (
                                    <div key={p.id} className="acc-picker__group">
                                      <div className="row-2">
                                        <Selo selo={seloDoProvedor({ id: p.id, nome: p.nome })} tamanho="sm" />
                                        <strong>{p.nome}</strong>
                                      </div>
                                      {p.contas.map((c) => {
                                        const ids = e.alvo.type === 'accounts' ? e.alvo.ids : [];
                                        return (
                                          <label key={c.id} className="check">
                                            <input
                                              type="checkbox"
                                              checked={ids.includes(c.id)}
                                              onChange={(ev) => {
                                                const marcado = ev.currentTarget.checked;
                                                mudar(e.chave, (x) => {
                                                  const atuais = x.alvo.type === 'accounts' ? x.alvo.ids : [];
                                                  return { ...x, ajuste: null, alvo: { type: 'accounts', ids: marcado ? [...atuais, c.id] : atuais.filter((y) => y !== c.id) } };
                                                });
                                              }}
                                            />
                                            <Lampada tipo={ESTADO_DA_CONTA[c.status as keyof typeof ESTADO_DA_CONTA]?.lamp ?? 'off'} />
                                            <span className="t-mono">{c.alias}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  ))
                                ) : (
                                  <p className="t-sm t-faint">{e.modelo ? t.alvo.nenhumProvedorServe : t.alvo.escolhaOModelo}</p>
                                )}
                              </div>
                            )}
                            {e.ajuste ? (
                              <div className="callout callout--lamp" role="status">
                                <Icone nome="info" />
                                <div className="callout__body">
                                  <span>{avisoDoAjuste(e.ajuste, e.modelo)}</span>
                                </div>
                              </div>
                            ) : null}
                          </fieldset>
                          <details className="stage-detail stage-ajustes">
                            <summary>
                              <span className="stage-ajustes__titulo">
                                <span className="t-label">{t.ajustes.titulo}</span>
                                <span className="t-sm t-muted">
                                  {ESTRATEGIA[e.estrategia].rotulo} · {e.timeoutS} s · {plural(e.tentativas, ...c.plural.tentativa)} · {e.sticky ? t.ajustes.afinidadeLigada : t.ajustes.semAfinidade}
                                </span>
                              </span>
                              <Icone nome="chevron-down" />
                            </summary>
                            <div className="stage-ajustes__corpo form-grid">
                              <div className="field span-2">
                                <label htmlFor={`estrategia-${e.chave}`}>{t.ajustes.estrategia}</label>
                                <Seletor
                                  id={`estrategia-${e.chave}`}
                                  valor={e.estrategia}
                                  aoMudar={(v) => {
                                    const estrategia = v as EstagioDoCombo['estrategia'];
                                    mudar(e.chave, (x) => ({ ...x, estrategia }));
                                  }}
                                  opcoes={opcoesDoMapa(ESTRATEGIA)}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`timeout-${e.chave}`}>
                                  {t.ajustes.tempoLimite} <span className="field__req">*</span>
                                </label>
                                <input
                                  className="input"
                                  id={`timeout-${e.chave}`}
                                  type="number"
                                  min={TEMPO_LIMITE_S.min}
                                  max={TEMPO_LIMITE_S.max}
                                  step={1}
                                  required
                                  value={e.timeoutS}
                                  onChange={(ev) => {
                                    const v = ev.currentTarget.valueAsNumber;
                                    mudar(e.chave, (x) => ({ ...x, timeoutS: Number.isNaN(v) ? 0 : v }));
                                  }}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`tentativas-${e.chave}`}>
                                  {t.ajustes.tentativas} <span className="field__req">*</span>
                                </label>
                                <input
                                  className="input"
                                  id={`tentativas-${e.chave}`}
                                  type="number"
                                  min={1}
                                  max={6}
                                  step={1}
                                  required
                                  value={e.tentativas}
                                  onChange={(ev) => {
                                    const v = ev.currentTarget.valueAsNumber;
                                    mudar(e.chave, (x) => ({ ...x, tentativas: Number.isNaN(v) ? 0 : v }));
                                  }}
                                />
                              </div>
                              <div className="span-2">
                                <Interruptor nome={`sticky-${e.chave}`} ligado={e.sticky} rotulo={t.ajustes.afinidade} dica={t.ajustes.afinidadeDica} aoMudar={(v) => mudar(e.chave, (x) => ({ ...x, sticky: v }))} />
                              </div>
                            </div>
                          </details>
                        </div>
                        <div className="stage__live">
                          {vivas.length ? (
                            vivas.map((id) => {
                              const c = contas.get(id)!;
                              const estado = ESTADO_DA_CONTA[c.status as keyof typeof ESTADO_DA_CONTA];
                              return (
                                <span key={id} className="chip" title={`${c.provedorNome} · ${c.rotulo} · ${estado?.rotulo ?? c.status}`}>
                                  <Lampada tipo={estado?.lamp ?? 'off'} />
                                  <span className="t-mono">{`${c.provedorId}@${c.alias}`}</span>
                                </span>
                              );
                            })
                          ) : e.modelo ? (
                            <span className="badge badge--stop">
                              <Icone nome="alert" />
                              {t.estagio.nenhumaContaValida}
                            </span>
                          ) : (
                            // Estágio recém-criado: ainda não é erro, só falta o modelo.
                            <span className="t-sm t-faint">{t.estagio.escolhaOModelo}</span>
                          )}
                        </div>
                      </div>
                      {i < estagios.length - 1 ? (
                        <fieldset className="stage__gate">
                          <legend className="t-label">{t.estagio.passaPara(i + 2)}</legend>
                          <div className="chip-list">
                            {PORTOES.map((k) => (
                              <label key={k} className="check check--chip">
                                <input
                                  type="checkbox"
                                  checked={e.avancaEm.includes(k)}
                                  onChange={(ev) => {
                                    const marcado = ev.currentTarget.checked;
                                    mudar(e.chave, (x) => ({ ...x, avancaEm: marcado ? [...new Set([...x.avancaEm, k])] : x.avancaEm.filter((y) => y !== k) }));
                                  }}
                                />
                                {PORTAO[k].rotulo}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="btn add-stage" onClick={adicionar} disabled={estagios.length >= 8}>
                <Icone nome="plus" />
                {t.linhaDeEstagios.adicionar}
              </button>
              <div className="line-end">
                <span className="line-end__dot" aria-hidden="true">
                  <Icone nome="x" />
                </span>
                <div>
                  <strong>{t.linhaDeEstagios.semSaida}</strong>
                  <p className="t-sm t-muted">{t.linhaDeEstagios.semSaidaTexto}</p>
                </div>
              </div>
            </div>
          </section>

          <aside className="stack">
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.identificacao.titulo}</h2>
                </div>
              </div>
              <div className="card__body">
                <div className="form">
                  <div className="field">
                    <label htmlFor="c-nome">
                      {c.nome} <span className="field__req">*</span>
                    </label>
                    <input
                      className="input input--mono"
                      id="c-nome"
                      required
                      pattern="[a-z0-9][a-z0-9\-]{1,39}"
                      title={t.identificacao.nomeRegra}
                      value={nome}
                      onChange={(ev) => setNome(ev.currentTarget.value)}
                      placeholder={t.identificacao.nomeExemplo}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <span className="field__hint">{rico(t.identificacao.nomeDica(Boolean(inicial)))}</span>
                  </div>
                  <div className="field">
                    <label htmlFor="c-desc">{c.descricao}</label>
                    <textarea className="textarea" id="c-desc" rows={3} maxLength={200} value={descricao} onChange={(ev) => setDescricao(ev.currentTarget.value)} placeholder={t.identificacao.descricaoExemplo} />
                  </div>
                  <Interruptor nome="ativo" ligado={ativo} rotulo={t.identificacao.ativo} dica={t.identificacao.ativoDica} aoMudar={setAtivo} />
                </div>
              </div>
            </section>
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.previa.titulo}</h2>
                  <p>{t.previa.texto}</p>
                </div>
              </div>
              <div className="card__body">
                <ol className="preview-list">
                  {estagios.map((e, i) => {
                    const vivas = validas(e);
                    const ok = vivas.filter((id) => ATENDENDO.has(contas.get(id)!.status)).length;
                    return (
                      <li key={e.chave}>
                        <span className="t-label">{t.estagio.titulo(i + 1)}</span>
                        <span className="t-mono">{e.modelo || '—'}</span>
                        {e.modelo ? (
                          <span className={`t-sm ${ok ? 't-go' : 't-stop'}`}>{t.previa.atendendo(ok, vivas.length)}</span>
                        ) : (
                          <span className="t-sm t-faint">{t.previa.semModelo}</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </section>
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{economia.cartao.titulo}</h2>
                  <p>{economia.cartao.combo}</p>
                </div>
              </div>
              <div className="card__body">
                <PoliticaDeCompressao id="c-ec" nivel="combo" valor={compressao} aoMudar={setCompressao} instancia={dados.compressao} desabilitado={!podeEditar} />
              </div>
            </section>
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>{t.comoChamar.titulo}</h2>
                </div>
              </div>
              <div className="card__body">
                <BlocoDeCodigo titulo={t.comoChamar.corpo} codigo={t.comoChamar.corpoDeExemplo(nomeMostrado)} />
                <p className="t-xs t-faint">
                  {t.comoChamar.escolherContas} <code>{nomeMostrado}@tag:{t.comoChamar.etiquetaDeExemplo}</code>
                  {t.comoChamar.seAChavePermitir}
                </p>
              </div>
            </section>
            {inicial && podeEditar ? (
              <button type="button" className="btn btn--danger" onClick={() => void excluir()}>
                <Icone nome="trash" />
                {t.exclusao.botao}
              </button>
            ) : null}
          </aside>
        </fieldset>
      </form>
    </div>
  );
}
