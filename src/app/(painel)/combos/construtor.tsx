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
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesDoMapa, type FontesDeModelo } from '@/components/seletor-lista';
import { TEMPO_LIMITE_S } from '@/engine/limites';
import { plural } from '@/lib/formato';
import { ESTADO_DA_CONTA, ESTRATEGIA, PORTAO } from '@/lib/rotulos';
import { textosDosCabecalhos } from '@/i18n/cabecalhos';
import { useTextos } from '@/i18n/cliente';
import { seloDoProvedor } from '@/lib/selos';
import type { DadosDoConstrutor, EstagioDoCombo, FormularioDoCombo } from '@/server/painel/combos';
import { acaoCriarCombo, acaoEditarCombo, acaoExcluirCombo } from './acoes';
import { leitorDoConstrutor, type Ajuste, type Alvo } from './alvo';

/** `ajuste`: o alvo que mudou sozinho ao trocar o modelo, para a linha avisar. Só da tela: não vai ao servidor. */
type Estagio = EstagioDoCombo & { chave: number; ajuste?: Ajuste | null };

const ALVOS: Array<[Alvo['type'], string]> = [
  ['pool', 'Pool'],
  ['accounts', 'Contas escolhidas'],
  ['provider', 'Provedor inteiro'],
];
const ATENDENDO = new Set(['ok', 'warn']);
const PORTOES = Object.keys(PORTAO) as Array<keyof typeof PORTAO>;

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
  const roteador = useRouter();
  const { mostrar, conferir, confirmar, avisar } = useResultado();
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [ativo, setAtivo] = useState(inicial?.ativo ?? true);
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
    const origem = de.type === 'pool' ? `O pool ${leitor.pool(de.id)?.nome ?? de.id} não tem conta que sirva` : de.type === 'provider' ? `O provedor ${leitor.provedor(de.id)?.nome ?? de.id} não serve` : 'As contas escolhidas não servem';
    const destino = para.type === 'pool' ? `o pool ${leitor.pool(para.id)?.nome ?? para.id}` : para.type === 'provider' ? `o provedor ${leitor.provedor(para.id)?.nome ?? para.id}` : `as contas de ${contas.get(para.ids[0] ?? '')?.provedorNome ?? 'quem serve'}`;
    return (
      <>
        {origem} <code>{modelo}</code>: o estágio passou para {destino}. Troque se preferir outro.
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
        titulo: 'Há estágio sem conta válida',
        mensagem: `${sem.length === 1 ? 'O estágio' : 'Os estágios'} ${sem.map((x) => x.i + 1).join(', ')} não ${sem.length === 1 ? 'tem' : 'têm'} nenhuma conta que sirva o modelo escolhido. Troque o modelo ou o alvo.`,
        itens: sem.map((x) => ({ rotulo: `Estágio ${x.i + 1} · ${x.e.modelo}`, elemento: document.getElementById(`modelo-${x.e.chave}`) ?? undefined })),
      });
    }
    const corpo: FormularioDoCombo = { nome: nome.trim(), descricao: descricao.trim(), ativo, estagios: estagios.map((e) => ({ modelo: e.modelo, alvo: e.alvo, estrategia: e.estrategia, avancaEm: e.avancaEm, timeoutS: e.timeoutS, tentativas: e.tentativas, sticky: e.sticky })) };
    const r = await chamar(async () => inicial ? await acaoEditarCombo(inicial.nome, corpo) : await acaoCriarCombo(corpo));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar', mensagem: r.mensagem });
    mostrar({
      ok: true,
      titulo: inicial ? 'Combo salvo' : 'Combo criado',
      mensagem: (
        <>
          <code>{r.dados.id}</code> tem {plural(estagios.length, 'estágio', 'estágios')}.{' '}
          {inicial ? 'As próximas requisições já seguem a linha nova.' : 'Libere-o nas chaves que devem usá-lo (Modelos e combos, na tela da chave).'}
        </>
      ),
    });
    if (!inicial || r.dados.id !== inicial.nome) roteador.replace(`/combos/${encodeURIComponent(r.dados.id)}`);
    roteador.refresh();
  }

  async function excluir() {
    if (!inicial) return;
    const sim = await confirmar({
      titulo: `Excluir o combo ${inicial.nome}?`,
      mensagem: chavesQueUsam.length
        ? `Ele está liberado em ${plural(chavesQueUsam.length, 'chave', 'chaves')} (${chavesQueUsam.join(', ')}). Elas deixam de enxergá-lo, e chamadas a ele passam a receber 404.`
        : 'Chamadas a ele passam a receber 404. Não dá para desfazer.',
      rotulo: 'Excluir combo',
      perigo: true,
      digitar: inicial.nome,
    });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirCombo(inicial.nome));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível excluir', mensagem: r.mensagem });
    avisar(`Combo ${inicial.nome} excluído`);
    roteador.push('/combos');
  }

  if (!dados.provedores.length) {
    return <Vazio icone="plug" titulo="Nenhum provedor conectado" texto="Um estágio precisa de contas que sirvam o modelo. Conecte um provedor antes de montar o combo." />;
  }

  const nomeMostrado = nome.trim() || 'nome-do-combo';

  return (
    <div className="stack-6">
      <CabecalhoDaPagina
        {...cabecalhos.combo}
        titulo={inicial ? `Combo ${inicial.nome}` : cabecalhos.combo.titulo}
        acoes={
          podeEditar ? (
            <button className="btn btn--primary" form="combo-form" type="submit" disabled={enviando}>
              <Icone nome="check" />
              {enviando ? 'Salvando…' : 'Salvar combo'}
            </button>
          ) : undefined
        }
      />
      <form className="grid-main-side" id="combo-form" noValidate onSubmit={salvar}>
        <fieldset disabled={!podeEditar} className="contents">
          <section className="card">
            <div className="card__head">
              <div className="card__title">
                <h2>Linha de estágios</h2>
                <p>O roteador percorre na ordem e para no primeiro que responder.</p>
              </div>
            </div>
            <div className="card__body">
              <div className="line-entry">
                <span className="line-entry__dot" aria-hidden="true" />
                <span className="t-label">Pedido chega</span>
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
                          <span className="t-label">Estágio {i + 1}</span>
                          <div className="stage__tools">
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Subir o estágio ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                              <Icone nome="chevron-up" />
                            </button>
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Descer o estágio ${i + 1}`} disabled={i === estagios.length - 1} onClick={() => mover(i, 1)}>
                              <Icone nome="chevron-down" />
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--icon btn--sm"
                              aria-label={`Duplicar o estágio ${i + 1}`}
                              disabled={estagios.length >= 8}
                              onClick={() => duplicar(e, i)}
                            >
                              <Icone nome="copy" />
                            </button>
                            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remover o estágio ${i + 1}`} disabled={estagios.length === 1} onClick={() => setEstagios((atual) => atual.filter((x) => x.chave !== e.chave))}>
                              <Icone nome="trash" />
                            </button>
                          </div>
                        </div>
                        <div className="form">
                          <div className="field">
                            <label htmlFor={`modelo-${e.chave}`}>
                              Modelo <span className="field__req">*</span>
                            </label>
                            <SeletorDeModelo id={`modelo-${e.chave}`} obrigatorio valor={e.modelo} aoMudar={(modelo) => mudar(e.chave, (x) => trocarModelo(x, modelo))} fontes={fontesDeModelo} />
                          </div>
                          <fieldset className="field">
                            <legend className="field__label">Contas que atendem</legend>
                            <div className="seg" role="radiogroup" aria-label={`Alvo do estágio ${i + 1}`}>
                              {ALVOS.map(([tipo, rotulo]) => (
                                <label key={tipo}>
                                  <input type="radio" name={`alvo-${e.chave}`} checked={e.alvo.type === tipo} disabled={tipo === 'pool' && !dados.pools.length} onChange={() => mudar(e.chave, (x) => trocarTipoDoAlvo(x, tipo))} />
                                  {rotulo}
                                </label>
                              ))}
                            </div>
                            {e.alvo.type === 'pool' ? (
                              <Seletor
                                rotulo="Pool"
                                valor={e.alvo.id}
                                aoMudar={(id) => trocarAlvo(e.chave, { type: 'pool', id })}
                                opcoes={dados.pools.map((p) => {
                                  const servindo = leitor.validas({ type: 'pool', id: p.id }, e.modelo).length;
                                  return {
                                    valor: p.id,
                                    rotulo: p.nome,
                                    descricao: e.modelo ? `${servindo} de ${plural(p.membros.length, 'conta', 'contas')} ${servindo === 1 ? 'serve' : 'servem'} este modelo` : plural(p.membros.length, 'conta', 'contas'),
                                    indisponivel: p.membros.length === 0 ? 'pool sem contas' : Boolean(e.modelo) && servindo === 0 && 'nenhuma conta serve este modelo',
                                  };
                                })}
                              />
                            ) : e.alvo.type === 'provider' ? (
                              <Seletor
                                rotulo="Provedor"
                                valor={e.alvo.id}
                                aoMudar={(id) => trocarAlvo(e.chave, { type: 'provider', id })}
                                opcoes={dados.provedores.map((p) => ({
                                  valor: p.id,
                                  rotulo: p.nome,
                                  descricao: plural(p.contas.length, 'conta', 'contas'),
                                  indisponivel: Boolean(e.modelo) && !serve(p.id, e.modelo) ? 'não serve este modelo' : p.contas.length === 0 && 'sem conta conectada',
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
                                  <p className="t-sm t-faint">{e.modelo ? 'Nenhum provedor conectado serve este modelo.' : 'Escolha o modelo para ver as contas que o servem.'}</p>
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
                                <span className="t-label">Ajustes do estágio</span>
                                <span className="t-sm t-muted">
                                  {ESTRATEGIA[e.estrategia].rotulo} · {e.timeoutS} s · {plural(e.tentativas, 'tentativa', 'tentativas')} · {e.sticky ? 'afinidade ligada' : 'sem afinidade'}
                                </span>
                              </span>
                              <Icone nome="chevron-down" />
                            </summary>
                            <div className="stage-ajustes__corpo form-grid">
                              <div className="field span-2">
                                <label htmlFor={`estrategia-${e.chave}`}>Estratégia entre as contas</label>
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
                                  Tempo limite (s) <span className="field__req">*</span>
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
                                  Tentativas no estágio <span className="field__req">*</span>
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
                                <Interruptor nome={`sticky-${e.chave}`} ligado={e.sticky} rotulo="Afinidade de sessão neste estágio" dica="Mantém a conversa na mesma conta enquanto ela responder." aoMudar={(v) => mudar(e.chave, (x) => ({ ...x, sticky: v }))} />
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
                              Nenhuma conta válida neste estágio
                            </span>
                          ) : (
                            // Estágio recém-criado: ainda não é erro, só falta o modelo.
                            <span className="t-sm t-faint">Escolha o modelo para ver as contas que atendem.</span>
                          )}
                        </div>
                      </div>
                      {i < estagios.length - 1 ? (
                        <fieldset className="stage__gate">
                          <legend className="t-label">Passa para o estágio {i + 2} quando</legend>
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
                Adicionar estágio
              </button>
              <div className="line-end">
                <span className="line-end__dot" aria-hidden="true">
                  <Icone nome="x" />
                </span>
                <div>
                  <strong>Sem saída</strong>
                  <p className="t-sm t-muted">Se todos os estágios esgotarem, o cliente recebe 503 com o motivo de cada conta e o horário em que a primeira volta.</p>
                </div>
              </div>
            </div>
          </section>

          <aside className="stack">
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>Identificação</h2>
                </div>
              </div>
              <div className="card__body">
                <div className="form">
                  <div className="field">
                    <label htmlFor="c-nome">
                      Nome <span className="field__req">*</span>
                    </label>
                    <input
                      className="input input--mono"
                      id="c-nome"
                      required
                      pattern="[a-z0-9][a-z0-9\-]{1,39}"
                      title="2 a 40 caracteres: letras minúsculas, números e hífen"
                      value={nome}
                      onChange={(ev) => setNome(ev.currentTarget.value)}
                      placeholder="dev-pesado"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <span className="field__hint">
                      É o que o cliente manda no campo <code>model</code>.{inicial ? ' Renomear atualiza as chaves, os modelos virtuais e as regras que o citam.' : ''}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor="c-desc">Descrição</label>
                    <textarea className="textarea" id="c-desc" rows={3} maxLength={200} value={descricao} onChange={(ev) => setDescricao(ev.currentTarget.value)} placeholder="Para que serve" />
                  </div>
                  <Interruptor nome="ativo" ligado={ativo} rotulo="Combo ativo" dica="Desligado, chamadas a ele recebem 503." aoMudar={setAtivo} />
                </div>
              </div>
            </section>
            <section className="card">
              <div className="card__head">
                <div className="card__title">
                  <h2>Prévia agora</h2>
                  <p>Quantas contas de cada estágio estão atendendo neste momento.</p>
                </div>
              </div>
              <div className="card__body">
                <ol className="preview-list">
                  {estagios.map((e, i) => {
                    const vivas = validas(e);
                    const ok = vivas.filter((id) => ATENDENDO.has(contas.get(id)!.status)).length;
                    return (
                      <li key={e.chave}>
                        <span className="t-label">Estágio {i + 1}</span>
                        <span className="t-mono">{e.modelo || '—'}</span>
                        {e.modelo ? (
                          <span className={`t-sm ${ok ? 't-go' : 't-stop'}`}>
                            {ok} de {plural(vivas.length, 'conta atendendo agora', 'contas atendendo agora')}
                          </span>
                        ) : (
                          <span className="t-sm t-faint">sem modelo ainda</span>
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
                  <h2>Como chamar</h2>
                </div>
              </div>
              <div className="card__body">
                <BlocoDeCodigo titulo="Corpo da requisição" codigo={`{\n  "model": "${nomeMostrado}",\n  "messages": [ … ]\n}`} />
                <p className="t-xs t-faint">
                  Para escolher contas dentro do combo: <code>{nomeMostrado}@tag:time</code>, se a chave permitir seletor.
                </p>
              </div>
            </section>
            {inicial && podeEditar ? (
              <button type="button" className="btn btn--danger" onClick={() => void excluir()}>
                <Icone nome="trash" />
                Excluir combo
              </button>
            ) : null}
          </aside>
        </fieldset>
      </form>
    </div>
  );
}
