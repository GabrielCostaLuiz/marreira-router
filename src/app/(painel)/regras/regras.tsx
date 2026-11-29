'use client';
// Tela de Regras: a fila em ordem (SE … ENTÃO …), ligar/desligar num toque, subir/descer, e o editor com condições e
// ação na forma exata do motor. Gravar responde em modal; ligar/desligar e mover respondem com aviso leve.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Icone } from '@/components/icone';
import { Interruptor, Vazio } from '@/components/pecas';
import { tentar, useEnvio } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import type { Acao, Condicao } from '@/engine/regras';
import { ENDPOINTS_ROTEADOS as ENDPOINTS } from '@/lib/api-publica';
import { num } from '@/lib/formato';
import { ACOES, CAMPOS, CAPACIDADES_DA_REGRA, DIAS, OPERADORES, OPERADORES_DO_CAMPO, valorDaAcao, valorDaCondicao, type Campo } from '@/lib/regras-texto';
import type { OpcoesDasRegras, RegraDaLista } from '@/server/painel/regras';
import { acaoAlternarRegra, acaoCriarRegra, acaoEditarRegra, acaoExcluirRegra, acaoMoverRegra } from './acoes';


type Rascunho = { chave: number; campo: Campo; op: string; texto: string; numero: string; sim: boolean; de: string; ate: string; dias: number[]; chaves: string[] };
type RascunhoDaAcao = { tipo: Acao['tipo']; para: string; capacidades: string[]; contexto: 'nenhum' | 'pedido' | 'numero'; contextoNumero: string; seletor: string };

let sequencia = 0;
function rascunho(c?: Condicao): Rascunho {
  const base: Rascunho = { chave: ++sequencia, campo: c?.campo ?? 'client', op: c?.op ?? 'contains', texto: '', numero: '', sim: true, de: '22:00', ate: '06:00', dias: [0, 1, 2, 3, 4, 5, 6], chaves: [] };
  if (!c) return base;
  if (c.campo === 'client' || c.campo === 'model' || c.campo === 'endpoint') return { ...base, texto: c.valor };
  if (c.campo === 'input_tokens' || c.campo === 'key_budget') return { ...base, numero: String(c.valor) };
  if (c.campo === 'has_images') return { ...base, sim: c.valor };
  if (c.campo === 'time') return { ...base, de: c.valor.de, ate: c.valor.ate, dias: c.valor.dias };
  return { ...base, chaves: c.valor };
}

function paraCondicao(r: Rascunho): unknown {
  switch (r.campo) {
    case 'client':
    case 'model':
      return { campo: r.campo, op: r.op, valor: r.texto.trim() };
    case 'endpoint':
      return { campo: r.campo, op: 'eq', valor: r.texto.trim() };
    case 'input_tokens':
      return { campo: r.campo, op: r.op, valor: Number(r.numero) };
    case 'key_budget':
      return { campo: r.campo, op: 'gt', valor: Number(r.numero) };
    case 'has_images':
      return { campo: r.campo, op: 'is', valor: r.sim };
    case 'time':
      return { campo: r.campo, op: 'between', valor: { de: r.de, ate: r.ate, dias: r.dias } };
    case 'key':
      return { campo: r.campo, op: 'in', valor: r.chaves };
  }
}

function rascunhoDaAcao(a: Acao | null): RascunhoDaAcao {
  const base: RascunhoDaAcao = { tipo: a?.tipo ?? 'route', para: '', capacidades: [], contexto: 'nenhum', contextoNumero: '', seletor: '' };
  if (!a) return base;
  if (a.tipo === 'route') return { ...base, para: a.para };
  if (a.tipo === 'prefer') return { ...base, seletor: a.seletor.join(', ') };
  return { ...base, capacidades: a.capacidades, contexto: a.contextoMinimo === null ? 'nenhum' : a.contextoMinimo === 'pedido' ? 'pedido' : 'numero', contextoNumero: typeof a.contextoMinimo === 'number' ? String(a.contextoMinimo) : '' };
}

function paraAcao(a: RascunhoDaAcao): unknown {
  if (a.tipo === 'route') return { tipo: 'route', para: a.para.trim() };
  if (a.tipo === 'prefer') return { tipo: 'prefer', seletor: a.seletor.split(',').map((s) => s.trim()).filter(Boolean) };
  return { tipo: 'filter', capacidades: a.capacidades, contextoMinimo: a.contexto === 'nenhum' ? null : a.contexto === 'pedido' ? 'pedido' : Number(a.contextoNumero) };
}

function ValorDaCondicao({ r, opcoes, mudar, id }: { r: Rascunho; opcoes: OpcoesDasRegras; mudar: (m: Partial<Rascunho>) => void; id: string }) {
  if (r.campo === 'client' || r.campo === 'model') {
    return <input className="input input--mono" id={id} aria-label="Valor da condição" required maxLength={200} value={r.texto} onChange={(e) => mudar({ texto: e.currentTarget.value })} placeholder={r.campo === 'client' ? 'claude-cli' : 'claude-*'} autoComplete="off" spellCheck={false} />;
  }
  if (r.campo === 'endpoint') {
    return (
      <select className="select" id={id} aria-label="Valor da condição" required value={r.texto} onChange={(e) => mudar({ texto: e.currentTarget.value })}>
        <option value="" disabled>
          Escolha a rota
        </option>
        {ENDPOINTS.map((e) => (
          <option key={e}>{e}</option>
        ))}
      </select>
    );
  }
  if (r.campo === 'input_tokens' || r.campo === 'key_budget') {
    return (
      <input className="input" id={id} aria-label={r.campo === 'key_budget' ? 'Percentual do orçamento' : 'Tokens'} type="number" required min={0} max={r.campo === 'key_budget' ? 1000 : 10_000_000} step={1} value={r.numero} onChange={(e) => mudar({ numero: e.currentTarget.value })} placeholder={r.campo === 'key_budget' ? '80 (%)' : '150000'} />
    );
  }
  if (r.campo === 'has_images') {
    return (
      <select className="select" id={id} aria-label="Valor da condição" value={r.sim ? 'sim' : 'nao'} onChange={(e) => mudar({ sim: e.currentTarget.value === 'sim' })}>
        <option value="sim">sim</option>
        <option value="nao">não</option>
      </select>
    );
  }
  if (r.campo === 'time') {
    return (
      <div className="stack-2">
        <div className="faixa-de-hora">
          <input className="input" type="time" aria-label="Das" required value={r.de} onChange={(e) => mudar({ de: e.currentTarget.value })} />
          <span className="t-sm t-faint">às</span>
          <input className="input" type="time" aria-label="Até" required value={r.ate} onChange={(e) => mudar({ ate: e.currentTarget.value })} />
        </div>
        <div className="row-2 row-wrap" role="group" aria-label="Dias da semana">
          <input type="hidden" aria-required="true" data-label="Dias da semana" data-valid={r.dias.length ? '1' : '0'} />
          {DIAS.map((d, i) => (
            <label key={d} className="check">
              <input type="checkbox" checked={r.dias.includes(i)} onChange={(e) => mudar({ dias: e.currentTarget.checked ? [...r.dias, i] : r.dias.filter((x) => x !== i) })} />
              {d}
            </label>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="stack-2" role="group" aria-label="Chaves">
      <input type="hidden" aria-required="true" data-label="Chaves da condição" data-valid={r.chaves.length ? '1' : '0'} />
      {opcoes.chaves.map((k) => (
        <label key={k.id} className="check">
          <input type="checkbox" checked={r.chaves.includes(k.id)} onChange={(e) => mudar({ chaves: e.currentTarget.checked ? [...r.chaves, k.id] : r.chaves.filter((x) => x !== k.id) })} />
          {k.nome}
        </label>
      ))}
    </div>
  );
}

function EditorDaRegra({ regra, opcoes, aberto, aoFechar }: { regra: RegraDaLista | null; opcoes: OpcoesDasRegras; aberto: boolean; aoFechar: () => void }) {
  const roteador = useRouter();
  const { mostrar, conferir } = useResultado();
  const [enviando, chamar] = useEnvio();
  const [condicoes, setCondicoes] = useState<Rascunho[]>(regra?.condicoes.length ? regra.condicoes.map(rascunho) : [rascunho()]);
  const [acao, setAcao] = useState<RascunhoDaAcao>(rascunhoDaAcao(regra?.acao ?? null));
  const rotuloId = regra ? `dlg-regra-${regra.id}` : 'dlg-regra-nova';
  const mudar = (chave: number, m: Partial<Rascunho>) => setCondicoes((cs) => cs.map((c) => (c.chave === chave ? { ...c, ...m } : c)));

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!conferir(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const dados = { nome: String(fd.get('nome') ?? '').trim(), nota: String(fd.get('nota') ?? '').trim(), ativa: regra?.ativa ?? true, condicoes: condicoes.map(paraCondicao), acao: paraAcao(acao) };
    const r = await chamar(async () => regra ? await acaoEditarRegra(regra.id, dados) : await acaoCriarRegra(dados));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível salvar a regra', mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: regra ? 'Regra salva' : 'Regra criada', mensagem: `“${dados.nome}” vale a partir da próxima requisição. Teste no Simulador para ver o rastro com ela.` });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{regra ? 'Editar regra' : 'Nova regra'}</h2>
            <p>Todas as condições precisam valer. A ação roda antes do combo e entra no rastro da requisição.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="field">
            <label htmlFor={`${rotuloId}-nome`}>
              Nome <span className="field__req">*</span>
            </label>
            <input className="input" id={`${rotuloId}-nome`} name="nome" required maxLength={80} defaultValue={regra?.nome ?? ''} placeholder="O que esta regra faz, em uma frase" />
          </div>
          <fieldset className="field">
            <legend className="field__label">Condições (todas precisam valer)</legend>
            <div className="stack-2">
              {condicoes.map((c, i) => (
                <div key={c.chave} className="cond-row">
                  <select
                    className="select"
                    aria-label="Campo"
                    value={c.campo}
                    onChange={(e) => {
                      const campo = e.currentTarget.value as Campo;
                      mudar(c.chave, { campo, op: OPERADORES_DO_CAMPO[campo][0]!, texto: '', numero: '' });
                    }}
                  >
                    {(Object.keys(CAMPOS) as Campo[]).map((k) => (
                      <option key={k} value={k}>
                        {CAMPOS[k]}
                      </option>
                    ))}
                  </select>
                  <select className="select" aria-label="Operador" value={c.op} onChange={(e) => mudar(c.chave, { op: e.currentTarget.value })} disabled={OPERADORES_DO_CAMPO[c.campo].length < 2}>
                    {OPERADORES_DO_CAMPO[c.campo].map((o) => (
                      <option key={o} value={o}>
                        {OPERADORES[o]}
                      </option>
                    ))}
                  </select>
                  <ValorDaCondicao r={c} opcoes={opcoes} id={`${rotuloId}-v${i}`} mudar={(m) => mudar(c.chave, m)} />
                  <button type="button" className="btn btn--ghost btn--icon" aria-label="Remover condição" disabled={condicoes.length < 2} onClick={() => setCondicoes(condicoes.filter((x) => x.chave !== c.chave))}>
                    <Icone nome="x" />
                  </button>
                </div>
              ))}
              {condicoes.length < 8 ? (
                <button type="button" className="btn btn--sm add-cond" onClick={() => setCondicoes([...condicoes, rascunho({ campo: 'model', op: 'eq', valor: '' } as Condicao)])}>
                  <Icone nome="plus" />
                  Adicionar condição
                </button>
              ) : null}
            </div>
          </fieldset>
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-acao`}>Ação</label>
              <select className="select" id={`${rotuloId}-acao`} value={acao.tipo} onChange={(e) => setAcao({ ...acao, tipo: e.currentTarget.value as Acao['tipo'] })}>
                {(Object.keys(ACOES) as Array<Acao['tipo']>).map((k) => (
                  <option key={k} value={k}>
                    {ACOES[k]}
                  </option>
                ))}
              </select>
              <span className="field__hint">
                {acao.tipo === 'route' ? 'A primeira regra de rota que valer manda; as seguintes são ignoradas.' : acao.tipo === 'filter' ? 'Filtros se somam: candidatas sem o exigido saem, com o motivo no rastro.' : 'Só reordena: as outras contas continuam como reserva.'}
              </span>
            </div>
            {acao.tipo === 'route' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-para`}>
                  Para onde <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id={`${rotuloId}-para`} list={`${rotuloId}-destinos`} required maxLength={200} value={acao.para} onChange={(e) => setAcao({ ...acao, para: e.currentTarget.value })} placeholder="dev-pesado" autoComplete="off" spellCheck={false} />
                <datalist id={`${rotuloId}-destinos`}>
                  {opcoes.destinos.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                <span className="field__hint">Combo, modelo virtual, prefixo/modelo ou modelo.</span>
              </div>
            ) : acao.tipo === 'prefer' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-seletor`}>
                  Quais contas <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id={`${rotuloId}-seletor`} required maxLength={200} value={acao.seletor} onChange={(e) => setAcao({ ...acao, seletor: e.currentTarget.value })} placeholder="principal, tag:barato" autoComplete="off" spellCheck={false} />
                <span className="field__hint">Separadas por vírgula: apelido, cc@apelido ou tag:etiqueta.</span>
              </div>
            ) : (
              <fieldset className="field">
                <legend className="field__label">O que exigir</legend>
                <input type="hidden" aria-required="true" data-label="O que exigir" data-valid={acao.capacidades.length || acao.contexto !== 'nenhum' ? '1' : '0'} />
                <div className="row-2 row-wrap">
                  {Object.entries(CAPACIDADES_DA_REGRA).map(([k, rotulo]) => (
                    <label key={k} className="check">
                      <input type="checkbox" checked={acao.capacidades.includes(k)} onChange={(e) => setAcao({ ...acao, capacidades: e.currentTarget.checked ? [...acao.capacidades, k] : acao.capacidades.filter((x) => x !== k) })} />
                      {rotulo}
                    </label>
                  ))}
                </div>
                <div className="row-2 row-wrap">
                  <select className="select" aria-label="Contexto mínimo" value={acao.contexto} onChange={(e) => setAcao({ ...acao, contexto: e.currentTarget.value as RascunhoDaAcao['contexto'] })}>
                    <option value="nenhum">sem contexto mínimo</option>
                    <option value="pedido">contexto que caiba o pedido</option>
                    <option value="numero">contexto de pelo menos…</option>
                  </select>
                  {acao.contexto === 'numero' ? <input className="input" type="number" aria-label="Tokens de contexto" required min={1} step={1} value={acao.contextoNumero} onChange={(e) => setAcao({ ...acao, contextoNumero: e.currentTarget.value })} placeholder="200000" /> : null}
                </div>
              </fieldset>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${rotuloId}-nota`}>Por que existe (opcional)</label>
            <textarea className="textarea" id={`${rotuloId}-nota`} name="nota" rows={2} maxLength={300} defaultValue={regra?.nota ?? ''} />
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? 'Salvando…' : regra ? 'Salvar regra' : 'Criar regra'}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovaRegra({ opcoes }: { opcoes: OpcoesDasRegras }) {
  const [aberto, setAberto] = useState(false);
  const [vez, setVez] = useState(0);
  return (
    <>
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => {
          setVez((v) => v + 1);
          setAberto(true);
        }}
      >
        <Icone nome="plus" />
        Nova regra
      </button>
      <EditorDaRegra key={vez} regra={null} opcoes={opcoes} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

function CartaoDaRegra({ regra, ordem, total, opcoes, podeEditar }: { regra: RegraDaLista; ordem: number; total: number; opcoes: OpcoesDasRegras; podeEditar: boolean }) {
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);
  const nomes = new Map(opcoes.chaves.map((k) => [k.id, k.nome]));

  async function alternar(ativa: boolean) {
    const r = await tentar(() => acaoAlternarRegra(regra.id, ativa));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    avisar(ativa ? 'Regra ligada' : 'Regra desligada');
    roteador.refresh();
  }
  async function mover(direcao: -1 | 1) {
    const r = await tentar(() => acaoMoverRegra(regra.id, direcao));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    roteador.refresh();
  }
  async function excluir() {
    const sim = await confirmar({ titulo: 'Excluir a regra?', mensagem: `“${regra.nome}” deixa de valer na próxima requisição.`, rotulo: 'Excluir regra', perigo: true });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirRegra(regra.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? 'Não foi possível excluir', mensagem: r.mensagem });
    avisar('Regra excluída');
    roteador.refresh();
  }

  return (
    <li className={`rule${regra.ativa && regra.valida ? '' : ' is-off'}`}>
      <span className="rule__n" aria-label={`Ordem ${ordem}`}>
        {ordem}
      </span>
      <div className="rule__card">
        <div className="rule__head">
          <div className="grow">
            <strong>{regra.nome}</strong>
            {regra.nota ? <p className="t-sm t-muted">{regra.nota}</p> : null}
          </div>
          <span className="t-xs t-faint t-nowrap">{!regra.valida ? 'fora da forma: não vale' : regra.ativa ? `${num(regra.vezes24h)} ${regra.vezes24h === 1 ? 'vez' : 'vezes'} em 24 h` : 'desligada'}</span>
          {podeEditar && regra.valida ? <Interruptor nome={`ativa-${regra.id}`} ligado={regra.ativa} rotuloAcessivel="Regra ativa" aoMudar={alternar} /> : null}
        </div>
        <div className="rule__logic">
          <span className="rule__kw">SE</span>
          {regra.condicoes.map((c, j) => (
            <span key={j} className="contents">
              {j ? <span className="rule__kw rule__kw--and">E</span> : null}
              <span className="cond">
                <span>{CAMPOS[c.campo]}</span>
                <em>{OPERADORES[c.op]}</em>
                <code>{valorDaCondicao(c, nomes)}</code>
              </span>
            </span>
          ))}
        </div>
        {regra.acao ? (
          <div className="rule__logic">
            <span className="rule__kw rule__kw--then">ENTÃO</span>
            <span className="cond cond--then">
              <span>{ACOES[regra.acao.tipo]}</span>
              <code>{valorDaAcao(regra.acao)}</code>
            </span>
          </div>
        ) : null}
        {podeEditar ? (
          <div className="rule__foot">
            <button type="button" className="btn btn--ghost btn--sm" disabled={ordem === 1} onClick={() => mover(-1)}>
              <Icone nome="chevron-up" />
              Subir
            </button>
            <button type="button" className="btn btn--ghost btn--sm" disabled={ordem === total} onClick={() => mover(1)}>
              <Icone nome="chevron-down" />
              Descer
            </button>
            <span className="grow" />
            {regra.valida ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setVez((v) => v + 1);
                  setEditando(true);
                }}
              >
                <Icone nome="pencil" />
                Editar
              </button>
            ) : null}
            <button type="button" className="btn btn--ghost btn--sm" onClick={excluir}>
              <Icone nome="trash" />
              Excluir
            </button>
          </div>
        ) : null}
      </div>
      {podeEditar && regra.valida ? <EditorDaRegra key={vez} regra={regra} opcoes={opcoes} aberto={editando} aoFechar={() => setEditando(false)} /> : null}
    </li>
  );
}

export function FilaDeRegras({ regras, opcoes, podeEditar }: { regras: RegraDaLista[]; opcoes: OpcoesDasRegras; podeEditar: boolean }) {
  if (!regras.length) {
    return (
      <section className="card">
        <div className="card__body">
          <Vazio icone="split" titulo="Nenhuma regra ainda" texto="Sem regra, cada pedido vai direto para o combo, modelo ou provedor que ele chama. Uma regra muda isso por cliente, tamanho, horário ou chave." />
        </div>
      </section>
    );
  }
  return (
    <ol className="rules">
      {regras.map((r, i) => (
        <CartaoDaRegra key={r.id} regra={r} ordem={i + 1} total={regras.length} opcoes={opcoes} podeEditar={podeEditar} />
      ))}
    </ol>
  );
}
