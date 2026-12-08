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
import { Seletor } from '@/components/seletor';
import { SeletorDeModelo } from '@/components/seletor-de-modelo';
import { opcoesDoMapa, opcoesSimples } from '@/components/seletor-lista';
import type { Acao, Condicao } from '@/engine/regras';
import { useFormato, useIdioma, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasRegras } from '@/i18n/regras';
import { ENDPOINTS_ROTEADOS as ENDPOINTS } from '@/lib/api-publica';
import { OPERADORES_DO_CAMPO, textoDeRegraDe, type Campo } from '@/lib/regras-texto';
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
  if (c.campo === 'has_audio') return { ...base, sim: c.valor };
  if (c.campo === 'has_video') return { ...base, sim: c.valor };
  if (c.campo === 'has_file') return { ...base, sim: c.valor };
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
    case 'has_audio':
    case 'has_video':
    case 'has_file':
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
  const v = useTextos(textosDasRegras).valor;
  const { DIAS } = textoDeRegraDe(useIdioma());
  if (r.campo === 'client' || r.campo === 'model') {
    return <input className="input input--mono" id={id} aria-label={v.rotulo} required maxLength={200} value={r.texto} onChange={(e) => mudar({ texto: e.currentTarget.value })} placeholder={r.campo === 'client' ? v.clienteExemplo : v.modeloExemplo} autoComplete="off" spellCheck={false} />;
  }
  if (r.campo === 'endpoint') {
    return (
      <Seletor id={id} rotulo={v.rotulo} obrigatorio mono vazio={v.escolhaARota} valor={r.texto} aoMudar={(texto) => mudar({ texto })} opcoes={opcoesSimples(ENDPOINTS)} />
    );
  }
  if (r.campo === 'input_tokens' || r.campo === 'key_budget') {
    return (
      <input className="input" id={id} aria-label={r.campo === 'key_budget' ? v.percentual : v.tokens} type="number" required min={0} max={r.campo === 'key_budget' ? 1000 : 10_000_000} step={1} value={r.numero} onChange={(e) => mudar({ numero: e.currentTarget.value })} placeholder={r.campo === 'key_budget' ? '80 (%)' : '150000'} />
    );
  }
  if (r.campo === 'has_images' || r.campo === 'has_audio' || r.campo === 'has_video' || r.campo === 'has_file') {
    return (
      <Seletor
        id={id}
        rotulo={v.rotulo}
        valor={r.sim ? 'sim' : 'nao'}
        aoMudar={(escolhido) => mudar({ sim: escolhido === 'sim' })}
        opcoes={[
          { valor: 'sim', rotulo: v.sim },
          { valor: 'nao', rotulo: v.nao },
        ]}
      />
    );
  }
  if (r.campo === 'time') {
    return (
      <div className="stack-2">
        <div className="faixa-de-hora">
          <input className="input" type="time" aria-label={v.das} required value={r.de} onChange={(e) => mudar({ de: e.currentTarget.value })} />
          <span className="t-sm t-faint">{v.entreAs}</span>
          <input className="input" type="time" aria-label={v.ate} required value={r.ate} onChange={(e) => mudar({ ate: e.currentTarget.value })} />
        </div>
        <div className="row-2 row-wrap" role="group" aria-label={v.diasDaSemana}>
          <input type="hidden" aria-required="true" data-label={v.diasDaSemana} data-valid={r.dias.length ? '1' : '0'} />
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
    <div className="stack-2" role="group" aria-label={v.chaves}>
      <input type="hidden" aria-required="true" data-label={v.chavesDaCondicao} data-valid={r.chaves.length ? '1' : '0'} />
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
  const t = useTextos(textosDasRegras);
  const { ACOES, CAMPOS, CAPACIDADES_DA_REGRA, OPERADORES } = textoDeRegraDe(useIdioma());
  const comum = useTextos(textosComuns);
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
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? t.gravacao.naoFoiPossivel, mensagem: r.mensagem });
    aoFechar();
    mostrar({ ok: true, titulo: regra ? t.gravacao.salva : t.gravacao.criada, mensagem: t.gravacao.resumo(dados.nome) });
    roteador.refresh();
  }

  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} classe="dlg dlg--wide" rotuloId={rotuloId}>
      <form noValidate onSubmit={salvar} className="dlg__form">
        <header className="dlg__head">
          <div className="grow">
            <h2 id={rotuloId}>{regra ? t.editor.tituloEditar : t.editor.tituloNova}</h2>
            <p>{t.editor.texto}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={comum.fechar} onClick={aoFechar}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="field">
            <label htmlFor={`${rotuloId}-nome`}>
              {comum.nome} <span className="field__req">*</span>
            </label>
            <input className="input" id={`${rotuloId}-nome`} name="nome" required maxLength={80} defaultValue={regra?.nome ?? ''} placeholder={t.editor.nomeExemplo} />
          </div>
          <fieldset className="field">
            <legend className="field__label">{t.editor.condicoes}</legend>
            <div className="stack-2">
              {condicoes.map((c, i) => (
                <div key={c.chave} className="cond-row">
                  <Seletor
                    rotulo={t.editor.campo}
                    valor={c.campo}
                    aoMudar={(v) => {
                      const campo = v as Campo;
                      mudar(c.chave, { campo, op: OPERADORES_DO_CAMPO[campo][0]!, texto: '', numero: '' });
                    }}
                    opcoes={opcoesDoMapa(CAMPOS)}
                  />
                  <Seletor rotulo={t.editor.operador} valor={c.op} aoMudar={(op) => mudar(c.chave, { op })} desabilitado={OPERADORES_DO_CAMPO[c.campo].length < 2} opcoes={opcoesDoMapa(OPERADORES, OPERADORES_DO_CAMPO[c.campo])} />
                  <ValorDaCondicao r={c} opcoes={opcoes} id={`${rotuloId}-v${i}`} mudar={(m) => mudar(c.chave, m)} />
                  <button type="button" className="btn btn--ghost btn--icon" aria-label={t.editor.removerCondicao} disabled={condicoes.length < 2} onClick={() => setCondicoes(condicoes.filter((x) => x.chave !== c.chave))}>
                    <Icone nome="x" />
                  </button>
                </div>
              ))}
              {condicoes.length < 8 ? (
                <button type="button" className="btn btn--sm add-cond" onClick={() => setCondicoes([...condicoes, rascunho({ campo: 'model', op: 'eq', valor: '' } as Condicao)])}>
                  <Icone nome="plus" />
                  {t.editor.adicionarCondicao}
                </button>
              ) : null}
            </div>
          </fieldset>
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`${rotuloId}-acao`}>{t.acao.rotulo}</label>
              <Seletor id={`${rotuloId}-acao`} valor={acao.tipo} aoMudar={(v) => setAcao({ ...acao, tipo: v as Acao['tipo'] })} opcoes={opcoesDoMapa(ACOES)} />
              <span className="field__hint">
                {acao.tipo === 'route' ? t.acao.route : acao.tipo === 'filter' ? t.acao.filter : t.acao.prefer}
              </span>
            </div>
            {acao.tipo === 'route' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-para`}>
                  {t.acao.paraOnde} <span className="field__req">*</span>
                </label>
                <SeletorDeModelo id={`${rotuloId}-para`} obrigatorio tamanhoMaximo={200} valor={acao.para} aoMudar={(para) => setAcao({ ...acao, para })} fontes={opcoes.destinos} />
                <span className="field__hint">{t.acao.paraOndeDica}</span>
              </div>
            ) : acao.tipo === 'prefer' ? (
              <div className="field">
                <label htmlFor={`${rotuloId}-seletor`}>
                  {t.acao.quaisContas} <span className="field__req">*</span>
                </label>
                <input className="input input--mono" id={`${rotuloId}-seletor`} required maxLength={200} value={acao.seletor} onChange={(e) => setAcao({ ...acao, seletor: e.currentTarget.value })} placeholder={t.acao.quaisContasExemplo} autoComplete="off" spellCheck={false} />
                <span className="field__hint">{t.acao.quaisContasDica}</span>
              </div>
            ) : (
              <fieldset className="field">
                <legend className="field__label">{t.acao.exigir}</legend>
                <input type="hidden" aria-required="true" data-label={t.acao.exigir} data-valid={acao.capacidades.length || acao.contexto !== 'nenhum' ? '1' : '0'} />
                <div className="row-2 row-wrap">
                  {Object.entries(CAPACIDADES_DA_REGRA).map(([k, rotulo]) => (
                    <label key={k} className="check">
                      <input type="checkbox" checked={acao.capacidades.includes(k)} onChange={(e) => setAcao({ ...acao, capacidades: e.currentTarget.checked ? [...acao.capacidades, k] : acao.capacidades.filter((x) => x !== k) })} />
                      {rotulo}
                    </label>
                  ))}
                </div>
                <div className="row-2 row-wrap">
                  <Seletor
                    rotulo={t.acao.contextoMinimo}
                    valor={acao.contexto}
                    aoMudar={(v) => setAcao({ ...acao, contexto: v as RascunhoDaAcao['contexto'] })}
                    opcoes={[
                      { valor: 'nenhum', rotulo: t.acao.contexto.nenhum },
                      { valor: 'pedido', rotulo: t.acao.contexto.pedido },
                      { valor: 'numero', rotulo: t.acao.contexto.numero },
                    ]}
                  />
                  {acao.contexto === 'numero' ? <input className="input" type="number" aria-label={t.acao.tokensDeContexto} required min={1} step={1} value={acao.contextoNumero} onChange={(e) => setAcao({ ...acao, contextoNumero: e.currentTarget.value })} placeholder="200000" /> : null}
                </div>
              </fieldset>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${rotuloId}-nota`}>{t.editor.nota}</label>
            <textarea className="textarea" id={`${rotuloId}-nota`} name="nota" rows={2} maxLength={300} defaultValue={regra?.nota ?? ''} />
          </div>
        </div>
        <footer className="dlg__foot">
          <button type="button" className="btn" onClick={aoFechar}>
            {comum.cancelar}
          </button>
          <button type="submit" className="btn btn--primary" disabled={enviando}>
            <Icone nome="check" />
            {enviando ? comum.salvando : regra ? t.editor.salvar : t.editor.criar}
          </button>
        </footer>
      </form>
    </Dialogo>
  );
}

export function BotaoNovaRegra({ opcoes }: { opcoes: OpcoesDasRegras }) {
  const t = useTextos(textosDasRegras);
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
        {t.nova}
      </button>
      <EditorDaRegra key={vez} regra={null} opcoes={opcoes} aberto={aberto} aoFechar={() => setAberto(false)} />
    </>
  );
}

function CartaoDaRegra({ regra, ordem, total, opcoes, podeEditar }: { regra: RegraDaLista; ordem: number; total: number; opcoes: OpcoesDasRegras; podeEditar: boolean }) {
  const t = useTextos(textosDasRegras);
  const { ACOES, CAMPOS, OPERADORES, valorDaAcao, valorDaCondicao } = textoDeRegraDe(useIdioma());
  const comum = useTextos(textosComuns);
  const { plural } = useFormato();
  const roteador = useRouter();
  const { mostrar, avisar, confirmar } = useResultado();
  const [editando, setEditando] = useState(false);
  const [vez, setVez] = useState(0);
  const nomes = new Map(opcoes.chaves.map((k) => [k.id, k.nome]));

  async function alternar(ativa: boolean) {
    const r = await tentar(() => acaoAlternarRegra(regra.id, ativa));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    avisar(ativa ? t.cartao.ligada : t.cartao.desligadaAviso);
    roteador.refresh();
  }
  async function mover(direcao: -1 | 1) {
    const r = await tentar(() => acaoMoverRegra(regra.id, direcao));
    if (!r.ok) return avisar(r.mensagem, 'stop');
    roteador.refresh();
  }
  async function excluir() {
    const sim = await confirmar({ titulo: t.cartao.excluirPergunta, mensagem: t.cartao.excluirConsequencia(regra.nome), rotulo: t.cartao.excluirBotao, perigo: true });
    if (!sim) return;
    const r = await tentar(() => acaoExcluirRegra(regra.id));
    if (!r.ok) return mostrar({ ok: false, titulo: r.titulo ?? comum.naoFoiPossivelExcluir, mensagem: r.mensagem });
    avisar(t.cartao.excluida);
    roteador.refresh();
  }

  return (
    <li className={`rule${regra.ativa && regra.valida ? '' : ' is-off'}`}>
      <span className="rule__n" aria-label={t.cartao.ordem(ordem)}>
        {ordem}
      </span>
      <div className="rule__card">
        <div className="rule__head">
          <div className="grow">
            <strong>{regra.nome}</strong>
            {regra.nota ? <p className="t-sm t-muted">{regra.nota}</p> : null}
          </div>
          <span className="t-xs t-faint t-nowrap">{!regra.valida ? t.cartao.foraDaForma : regra.ativa ? t.cartao.vezesEm24h(plural(regra.vezes24h, ...t.cartao.vez)) : t.cartao.desligada}</span>
          {podeEditar && regra.valida ? <Interruptor nome={`ativa-${regra.id}`} ligado={regra.ativa} rotuloAcessivel={t.cartao.ativa} aoMudar={alternar} /> : null}
        </div>
        <div className="rule__logic">
          <span className="rule__kw">{t.logica.se}</span>
          {regra.condicoes.map((c, j) => (
            <span key={j} className="contents">
              {j ? <span className="rule__kw rule__kw--and">{t.logica.e}</span> : null}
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
            <span className="rule__kw rule__kw--then">{t.logica.entao}</span>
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
              {t.cartao.subir}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" disabled={ordem === total} onClick={() => mover(1)}>
              <Icone nome="chevron-down" />
              {t.cartao.descer}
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
                {comum.editar}
              </button>
            ) : null}
            <button type="button" className="btn btn--ghost btn--sm" onClick={excluir}>
              <Icone nome="trash" />
              {comum.excluir}
            </button>
          </div>
        ) : null}
      </div>
      {podeEditar && regra.valida ? <EditorDaRegra key={vez} regra={regra} opcoes={opcoes} aberto={editando} aoFechar={() => setEditando(false)} /> : null}
    </li>
  );
}

export function FilaDeRegras({ regras, opcoes, podeEditar }: { regras: RegraDaLista[]; opcoes: OpcoesDasRegras; podeEditar: boolean }) {
  const t = useTextos(textosDasRegras);
  if (!regras.length) {
    return (
      <section className="card">
        <div className="card__body">
          <Vazio icone="split" titulo={t.vazio.titulo} texto={t.vazio.texto} />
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
