'use client';
// Buscador e testador de modelos. Duas portas para a mesma peça: o cartão "Modelos servidos" de um provedor e a busca
// geral da tela Modelos (todos os provedores). A lista vem do servidor (ao vivo do provedor + catálogo do motor) uma vez
// por abertura e a busca filtra aqui, sem nova chamada. "Testar" manda o pedido mínimo (1 token) pela conta escolhida e
// o resultado fica na linha; "Acrescentar" grava na hora na lista servida do provedor.
import { useState } from 'react';
import { Dialogo } from '@/components/dialogo';
import { Osso } from '@/components/esqueleto';
import { Icone } from '@/components/icone';
import { Vazio } from '@/components/pecas';
import { tentar } from '@/components/envio';
import { useResultado } from '@/components/resultado';
import { Seletor } from '@/components/seletor';
import { textosDoBuscador } from '@/i18n/buscador';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import type { TextosDoBuscador } from '@/i18n/pt/buscador';
import { textosDasRecusas } from '@/i18n/recusas';
import { FRASE_DO_TESTE_DE_FALA } from '@/lib/conta-do-teste';
import type { ModeloEncontrado, ModelosDoProvedor, SituacaoAoVivo, TesteDoModelo } from '@/server/painel/modelos-do-provedor';
import { acaoAcrescentarModelo, acaoModelosDeTodos, acaoModelosDoProvedor, acaoTestarModelo } from './acoes';

/** Quantas linhas o modal desenha de uma vez (OpenRouter passa de 300): a busca afina o resto. */
const LIMITE_DE_LINHAS = 120;
const ID_VALIDO = /^\S{1,160}$/;

const chaveDoTeste = (provedorId: string, modelo: string) => `${provedorId}/${modelo}`;

// ─── Teste de um modelo ──────────────────────────────────────────────────────────────────────────────────────────

/** Resultados e testes em curso, por provedor/modelo. O resultado de cada um fica na linha dele. */
export function useTestesDeModelo() {
  const [resultados, setResultados] = useState<Record<string, TesteDoModelo>>({});
  const [testando, setTestando] = useState<Record<string, boolean>>({});

  async function testar(provedorId: string, modelo: string, contaId: string | null) {
    const chave = chaveDoTeste(provedorId, modelo);
    setTestando((t) => ({ ...t, [chave]: true }));
    const r = await tentar(() => acaoTestarModelo(provedorId, { modelo, contaId }));
    setTestando((t) => {
      const resto = { ...t };
      delete resto[chave];
      return resto;
    });
    setResultados((x) => ({ ...x, [chave]: r.ok ? r.dados : { ok: false, modelo, conta: '', em: Date.now(), status: 0, mensagem: r.mensagem } }));
  }

  return {
    testar,
    resultado: (provedorId: string, modelo: string) => resultados[chaveDoTeste(provedorId, modelo)] ?? null,
    testando: (provedorId: string, modelo: string) => Boolean(testando[chaveDoTeste(provedorId, modelo)]),
  };
}

export function ResultadoDoTeste({ teste }: { teste: TesteDoModelo }) {
  const t = useTextos(textosDoBuscador);
  const { ms } = useFormato();
  const conta = teste.conta ? ` · ${t.teste.pelaConta(teste.conta)}` : '';
  return (
    <span className={`teste-modelo teste-modelo--${teste.ok ? 'ok' : 'falha'}`} role="status">
      <Icone nome={teste.ok ? 'check' : 'alert'} />
      <span>
        {teste.ok
          ? `${t.teste.respondeu(ms(teste.latenciaMs))}${conta}${teste.detalhe ? ` · ${teste.detalhe}` : ''}${teste.modeloServido ? ` · ${t.teste.provedorServiu(teste.modeloServido)}` : ''}`
          : `${teste.status ? `${teste.status} · ` : ''}${teste.mensagem}${conta}`}
      </span>
    </span>
  );
}

/** O código de um serviço de mídia (só em provedor só de mídia): fala e transcrição. */
export type ServicoDoModelo = keyof TextosDoBuscador['servico'];

/** Como cada serviço aparece na linha do modelo, no idioma da tela. */
export function useRotuloDoServico() {
  return useTextos(textosDoBuscador).servico;
}

/**
 * Botão "Testar" de um modelo. Pequeno na linha da lista; normal (`grande`) ao lado de um campo, na altura dele. O que o
 * teste faz depende do serviço: conversa manda "ping" (1 token), fala gera uma frase curta, transcrição não testa daqui.
 */
export function BotaoDeTestar({
  modelo,
  testando,
  semConta,
  desligado,
  grande,
  servico = null,
  aoTestar,
}: {
  modelo: string;
  testando: boolean;
  semConta?: boolean;
  desligado?: boolean;
  grande?: boolean;
  servico?: ServicoDoModelo | null;
  aoTestar: () => void;
}) {
  const t = useTextos(textosDoBuscador);
  // A mesma frase com que o servidor recusa o teste (fonte única: a recusa).
  const semTesteDeTranscricao = useTextos(textosDasRecusas).semTesteDeTranscricao.mensagem;
  const dica = semConta
    ? t.testar.semConta
    : servico === 'transcricao'
      ? semTesteDeTranscricao
      : servico === 'fala'
        ? t.testar.fala(FRASE_DO_TESTE_DE_FALA, FRASE_DO_TESTE_DE_FALA.length)
        : t.testar.conversa;
  return (
    <button
      type="button"
      className={grande ? 'btn' : 'btn btn--sm'}
      onClick={aoTestar}
      disabled={testando || semConta || desligado || servico === 'transcricao'}
      aria-label={t.testar.aria(modelo)}
      title={dica}
    >
      <Icone nome="play" />
      {testando ? t.testar.testando : t.testar.botao}
    </button>
  );
}

export function SeletorDeConta({
  id,
  contas,
  valor,
  aoMudar,
  rotulo,
}: {
  id: string;
  contas: { id: string; ref: string; status: string }[];
  valor: string;
  aoMudar: (contaId: string) => void;
  /** Sem dizer, "Testar pela conta". */
  rotulo?: string;
}) {
  const t = useTextos(textosDoBuscador);
  /** O estado de uma conta que não está atendendo, entre parênteses; conta saudável sai só com o nome. */
  const marca = (status: string) => (status === 'paused' ? t.conta.pausada : status === 'error' ? t.conta.comErro : status === 'cooldown' ? t.conta.emEspera : null);
  return (
    <div className="field">
      <label htmlFor={id}>{rotulo ?? t.conta.testarPela}</label>
      <Seletor id={id} valor={valor} aoMudar={aoMudar} opcoes={contas.map((c) => ({ valor: c.id, rotulo: marca(c.status) ? `${c.ref} (${marca(c.status)})` : c.ref }))} />
    </div>
  );
}

/** A situação da lista de um provedor. `sozinho` = é o único provedor na tela (aí o id digitado vira uma linha). */
function textoAoVivo(t: TextosDoBuscador, contarModelos: (n: number) => string, s: SituacaoAoVivo, repassa: boolean, sozinho: boolean): string {
  const qualquer = !repassa ? '' : sozinho ? t.aoVivo.qualquerIdSozinho : t.aoVivo.qualquerIdComFiltro;
  const base = ((): string => {
    switch (s.tipo) {
      case 'ok':
        return t.aoVivo.ok(contarModelos(s.total), s.conta);
      case 'falhou':
        return t.aoVivo.falhou(s.conta, s.mensagem);
      case 'sem-lista':
        return t.aoVivo.semLista;
      case 'sem-conta':
        return t.aoVivo.semConta;
    }
  })();
  return qualquer ? `${base} ${qualquer}` : base;
}

// ─── O modal ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Escopo = { tipo: 'provedor'; provedorId: string; nome: string } | { tipo: 'todos' };
type Mostrar = 'todos' | 'novos' | 'servidos';
const MOSTRAR: Mostrar[] = ['todos', 'novos', 'servidos'];

/** Botão "Buscar modelos" + o modal. Abrir é o que carrega a lista (uma chamada por abertura). */
export function BuscadorDeModelos({
  escopo,
  podeAcrescentar,
  aoAcrescentar,
  rotulo,
  classeDoBotao = 'btn',
  contaInicial = null,
}: {
  escopo: Escopo;
  podeAcrescentar: boolean;
  /** Avisa quem abriu (o cartão do provedor põe o modelo na lista dele). */
  aoAcrescentar?: (provedorId: string, modelo: ModeloEncontrado) => void;
  /** O texto do botão que abre o modal. Sem dizer, "Buscar modelos". */
  rotulo?: string;
  classeDoBotao?: string;
  /** Conta já escolhida por quem abriu (o seletor do cartão): o modal abre nela. */
  contaInicial?: string | null;
}) {
  const t = useTextos(textosDoBuscador);
  const c = useTextos(textosComuns);
  const { plural, tokens } = useFormato();
  const { avisar } = useResultado();
  const [aberto, setAberto] = useState(false);
  const [grupos, setGrupos] = useState<ModelosDoProvedor[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [mostrar, setMostrar] = useState<Mostrar>('todos');
  const [filtro, setFiltro] = useState('');
  const [contas, setContas] = useState<Record<string, string>>({});
  const [acrescentando, setAcrescentando] = useState<Record<string, boolean>>({});
  const testes = useTestesDeModelo();

  async function carregarTudo(renovar = false) {
    setCarregando(true);
    setErro(null);
    const r = await tentar(async () => (escopo.tipo === 'provedor' ? await acaoModelosDoProvedor(escopo.provedorId, { renovar, contaId: contaInicial }) : await acaoModelosDeTodos()));
    setCarregando(false);
    if (!r.ok) return setErro(r.mensagem);
    const lidos = Array.isArray(r.dados) ? r.dados : [r.dados];
    setGrupos(lidos);
    setContas(Object.fromEntries(lidos.flatMap((g) => (g.contaPadrao ? [[g.provedorId, g.contaPadrao.id]] : []))));
  }

  /** Trocar a conta muda a lista ao vivo (o plano de cada conta pode liberar modelos diferentes). */
  async function trocarConta(provedorId: string, contaId: string, renovar = false) {
    setContas((c) => ({ ...c, [provedorId]: contaId }));
    setCarregando(true);
    const r = await tentar(() => acaoModelosDoProvedor(provedorId, { contaId, renovar }));
    setCarregando(false);
    if (!r.ok) return setErro(r.mensagem);
    setGrupos((atual) => (atual ?? []).map((g) => (g.provedorId === provedorId ? r.dados : g)));
  }

  function abrir() {
    setAberto(true);
    if (!grupos && !carregando) return void carregarTudo();
    // Reaberto depois de trocar a conta no cartão: a lista ao vivo segue a conta nova.
    if (escopo.tipo === 'provedor' && contaInicial && contas[escopo.provedorId] !== contaInicial) void trocarConta(escopo.provedorId, contaInicial);
  }

  const visiveis = (grupos ?? []).filter((g) => !filtro || g.provedorId === filtro);
  const unico = visiveis.length === 1 ? visiveis[0]! : null;

  function atualizar() {
    if (unico && contas[unico.provedorId]) void trocarConta(unico.provedorId, contas[unico.provedorId]!, true);
    else void carregarTudo(true);
  }

  async function acrescentar(provedorId: string, modelo: ModeloEncontrado) {
    const chave = chaveDoTeste(provedorId, modelo.id);
    setAcrescentando((a) => ({ ...a, [chave]: true }));
    const r = await tentar(() => acaoAcrescentarModelo(provedorId, { modelo: modelo.id }));
    setAcrescentando((a) => {
      const resto = { ...a };
      delete resto[chave];
      return resto;
    });
    if (!r.ok) return avisar(r.mensagem, 'stop');
    setGrupos((atual) =>
      (atual ?? []).map((g) =>
        g.provedorId !== provedorId
          ? g
          : { ...g, modelos: g.modelos.some((m) => m.id === modelo.id) ? g.modelos.map((m) => (m.id === modelo.id ? { ...m, servido: true, removido: false } : m)) : [{ ...modelo, servido: true, removido: false }, ...g.modelos] },
      ),
    );
    aoAcrescentar?.(provedorId, { ...modelo, servido: true, removido: false });
    avisar(r.dados.jaServido ? t.linha.jaServido(modelo.id) : t.linha.acrescentado(modelo.id));
  }

  const termo = busca.trim().toLowerCase();
  const achadosPorGrupo = visiveis.map((g) =>
    g.modelos.filter((m) => (mostrar === 'todos' || (mostrar === 'servidos') === m.servido) && (!termo || `${m.id} ${m.nome ?? ''}`.toLowerCase().includes(termo))),
  );
  const total = achadosPorGrupo.reduce((soma, a) => soma + a.length, 0);
  const desenhados = visiveis.map((g, i) => {
    // O teto vale para o modal inteiro: cada grupo desenha o que sobrou depois dos anteriores.
    const antes = achadosPorGrupo.slice(0, i).reduce((soma, a) => soma + a.length, 0);
    const linhas = achadosPorGrupo[i]!.slice(0, Math.max(0, LIMITE_DE_LINHAS - antes));
    // O id digitado vira uma linha própria quando ninguém da lista tem exatamente esse id (provedor que repassa).
    const digitado = unico && g === unico && ID_VALIDO.test(busca.trim()) && !g.modelos.some((m) => m.id === busca.trim()) ? busca.trim() : null;
    return { g, linhas, digitado };
  });

  function linha(g: ModelosDoProvedor, m: ModeloEncontrado, digitado = false) {
    const teste = testes.resultado(g.provedorId, m.id);
    const chave = chaveDoTeste(g.provedorId, m.id);
    const detalhe = digitado
      ? t.linha.idDigitado
      : [m.nome, m.servico ? t.servico[m.servico] : null, m.contexto ? t.linha.contexto(tokens(m.contexto)) : null, t.origem[m.origem], m.removido ? t.linha.removido : null]
          .filter(Boolean)
          .join(' · ');
    return (
      <li key={`${digitado ? 'digitado:' : ''}${m.id}`} className="busca-modelo">
        <div className="busca-modelo__info">
          <strong className="t-mono">{m.id}</strong>
          <span className="t-xs t-muted">{detalhe}</span>
          {teste ? <ResultadoDoTeste teste={teste} /> : null}
        </div>
        <div className="busca-modelo__acoes">
          <BotaoDeTestar modelo={m.id} servico={m.servico} testando={testes.testando(g.provedorId, m.id)} semConta={!g.contaPadrao} aoTestar={() => void testes.testar(g.provedorId, m.id, contas[g.provedorId] ?? null)} />
          {m.servido ? (
            <span className="badge badge--go">
              <Icone nome="check" />
              {t.linha.servido}
            </span>
          ) : podeAcrescentar ? (
            <button type="button" className="btn btn--sm btn--primary" disabled={acrescentando[chave]} onClick={() => void acrescentar(g.provedorId, m)} aria-label={t.linha.acrescentarAria(m.id)}>
              <Icone nome="plus" />
              {acrescentando[chave] ? t.linha.acrescentando : t.linha.acrescentar}
            </button>
          ) : null}
        </div>
      </li>
    );
  }

  const titulo = escopo.tipo === 'provedor' ? t.modal.titulo.provedor(escopo.nome) : t.modal.titulo.todos;

  return (
    <>
      <button type="button" className={classeDoBotao} onClick={abrir}>
        <Icone nome="search" />
        {rotulo ?? t.buscar}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="dlg dlg--wide" rotuloId="dlg-buscar-modelos">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-buscar-modelos">{titulo}</h2>
            <p>{t.modal.texto}</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label={c.fechar} onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="filters">
            <div className="busca-modelos__campo">
              <label className="input-affix grow">
                <Icone nome="search" />
                <span className="sr-only">{t.modal.buscar}</span>
                <input
                  className="input input--mono"
                  value={busca}
                  onChange={(e) => setBusca(e.currentTarget.value)}
                  placeholder={t.modal.exemploDeBusca}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <button type="button" className="btn btn--ghost btn--icon" aria-label={t.modal.renovar} title={t.modal.renovar} onClick={atualizar} disabled={carregando}>
                <Icone nome="refresh" />
              </button>
            </div>
            {escopo.tipo === 'todos' && grupos && grupos.length > 1 ? (
              <Seletor rotulo={t.modal.provedor} valor={filtro} aoMudar={setFiltro} opcoes={[{ valor: '', rotulo: t.modal.todosOsProvedores }, ...grupos.map((g) => ({ valor: g.provedorId, rotulo: g.nome }))]} />
            ) : null}
          </div>
          <div className="row row-wrap busca-modelos__opcoes">
            <div className="seg" role="radiogroup" aria-label={t.modal.mostrar}>
              {MOSTRAR.map((k) => (
                <label key={k}>
                  <input type="radio" name="busca-mostrar" checked={mostrar === k} onChange={() => setMostrar(k)} />
                  {t.modal.recorte[k]}
                </label>
              ))}
            </div>
            {unico && unico.contas.length > 1 ? (
              <SeletorDeConta id="busca-conta" contas={unico.contas} valor={contas[unico.provedorId] ?? ''} aoMudar={(c) => void trocarConta(unico.provedorId, c)} />
            ) : null}
          </div>

          {carregando && !grupos ? (
            <div aria-busy="true">
              <span className="sr-only" role="status">
                {t.modal.carregando}
              </span>
              <ul className="busca-modelos">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <li key={i} className="busca-modelo">
                  <div className="busca-modelo__info grow">
                    <Osso largura="28ch" />
                    <Osso largura="20ch" />
                  </div>
                  <Osso largura={170} altura={32} redondo />
                </li>
              ))}
              </ul>
            </div>
          ) : erro && !grupos ? (
            <Vazio icone="alert" titulo={t.modal.falhou} texto={erro}>
              <button type="button" className="btn" onClick={() => void carregarTudo()}>
                <Icone nome="refresh" />
                {c.tentarDeNovo}
              </button>
            </Vazio>
          ) : (
            <div className={`stack-6${carregando ? ' is-atualizando' : ''}`} aria-busy={carregando || undefined}>
              {erro ? <p className="t-sm t-stop">{erro}</p> : null}
              {desenhados.map(({ g, linhas, digitado }) =>
                linhas.length || digitado || visiveis.length === 1 ? (
                  <section key={g.provedorId} className="busca-grupo">
                    <header className="busca-grupo__head">
                      {escopo.tipo === 'todos' ? (
                        <h3>
                          {g.nome} <code>{g.provedorId}/</code>
                        </h3>
                      ) : null}
                      <p className="t-xs t-muted">{textoAoVivo(t, (n) => plural(n, ...c.plural.modelo), g.aoVivo, g.repassaModelos, g === unico)}</p>
                    </header>
                    {linhas.length || digitado ? (
                      <ul className="busca-modelos">
                        {digitado ? linha(g, { id: digitado, nome: null, contexto: null, origem: 'manual', servido: false, removido: false, servico: null }, true) : null}
                        {linhas.map((m) => linha(g, m))}
                      </ul>
                    ) : null}
                  </section>
                ) : null,
              )}
              {total === 0 && !desenhados.some((d) => d.digitado) ? (
                <Vazio icone="search" titulo={t.modal.nenhum} texto={!termo ? t.modal.nenhumNaLista : unico ? t.modal.confiraOIdSemEspaco : t.modal.confiraOId} />
              ) : null}
              {total > LIMITE_DE_LINHAS ? <p className="t-xs t-muted">{t.modal.mostrando(LIMITE_DE_LINHAS, total)}</p> : null}
            </div>
          )}
        </div>
        <footer className="dlg__foot">
          <span className="t-xs t-muted push">{podeAcrescentar ? t.modal.rodapeDeQuemEdita : t.modal.rodapeDeQuemLe}</span>
          <button type="button" className="btn" onClick={() => setAberto(false)}>
            {c.fechar}
          </button>
        </footer>
      </Dialogo>
    </>
  );
}
