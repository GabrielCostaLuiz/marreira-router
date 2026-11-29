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
import { FRASE_DO_TESTE_DE_FALA, SEM_TESTE_DE_TRANSCRICAO } from '@/lib/conta-do-teste';
import { ms, tokens } from '@/lib/formato';
import type { ModeloEncontrado, ModelosDoProvedor, SituacaoAoVivo, TesteDoModelo } from '@/server/painel/modelos-do-provedor';
import { acaoAcrescentarModelo, acaoModelosDeTodos, acaoModelosDoProvedor, acaoTestarModelo } from './acoes';

/** Quantas linhas o modal desenha de uma vez (OpenRouter passa de 300): a busca afina o resto. */
const LIMITE_DE_LINHAS = 120;
const ID_VALIDO = /^\S{1,160}$/;

const ORIGEM: Record<ModeloEncontrado['origem'], string> = {
  'ao-vivo': 'lista ao vivo',
  catalogo: 'catálogo do motor',
  ambos: 'ao vivo e no catálogo',
  manual: 'acrescentado à mão',
};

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
  const conta = teste.conta ? ` · pela conta ${teste.conta}` : '';
  return (
    <span className={`teste-modelo teste-modelo--${teste.ok ? 'ok' : 'falha'}`} role="status">
      <Icone nome={teste.ok ? 'check' : 'alert'} />
      <span>
        {teste.ok
          ? `Respondeu em ${ms(teste.latenciaMs)}${conta}${teste.detalhe ? ` · ${teste.detalhe}` : ''}${teste.modeloServido ? ` · o provedor serviu ${teste.modeloServido}` : ''}`
          : `${teste.status ? `${teste.status} · ` : ''}${teste.mensagem}${conta}`}
      </span>
    </span>
  );
}

/** Como cada serviço aparece na linha do modelo (só em provedor só de mídia). */
export const ROTULO_DO_SERVICO = { fala: 'fala', transcricao: 'transcrição' } as const;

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
  servico?: keyof typeof ROTULO_DO_SERVICO | null;
  aoTestar: () => void;
}) {
  const dica = semConta
    ? 'Conecte uma conta para testar'
    : servico === 'transcricao'
      ? SEM_TESTE_DE_TRANSCRICAO
      : servico === 'fala'
        ? `Gera “${FRASE_DO_TESTE_DE_FALA}” com uma voz da conta (${FRASE_DO_TESTE_DE_FALA.length} caracteres do crédito)`
        : 'Manda “ping” pedindo 1 token a este modelo';
  return (
    <button
      type="button"
      className={grande ? 'btn' : 'btn btn--sm'}
      onClick={aoTestar}
      disabled={testando || semConta || desligado || servico === 'transcricao'}
      aria-label={`Testar ${modelo}`}
      title={dica}
    >
      <Icone nome="play" />
      {testando ? 'Testando…' : 'Testar'}
    </button>
  );
}

export function SeletorDeConta({
  id,
  contas,
  valor,
  aoMudar,
  rotulo = 'Testar pela conta',
}: {
  id: string;
  contas: { id: string; ref: string; status: string }[];
  valor: string;
  aoMudar: (contaId: string) => void;
  rotulo?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} className="select" value={valor} onChange={(e) => aoMudar(e.currentTarget.value)}>
        {contas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.ref}
            {c.status === 'paused' ? ' (pausada)' : c.status === 'error' ? ' (com erro)' : c.status === 'cooldown' ? ' (em espera)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A situação da lista de um provedor. `sozinho` = é o único provedor na tela (aí o id digitado vira uma linha). */
function textoAoVivo(s: SituacaoAoVivo, repassa: boolean, sozinho: boolean): string {
  const qualquer = !repassa
    ? ''
    : sozinho
      ? ' Aceita qualquer id: digite o id completo na busca para testar ou acrescentar.'
      : ' Aceita qualquer id: escolha este provedor no filtro e digite o id completo.';
  switch (s.tipo) {
    case 'ok':
      return `Ao vivo: ${s.total} modelo${s.total === 1 ? '' : 's'} pela conta ${s.conta}, somados ao catálogo do motor.${qualquer}`;
    case 'falhou':
      return `A lista ao vivo falhou pela conta ${s.conta} (${s.mensagem}). Mostrando o catálogo do motor.${qualquer}`;
    case 'sem-lista':
      return `Este provedor não publica a lista de modelos: mostrando o catálogo do motor.${qualquer}`;
    case 'sem-conta':
      return `Sem conta conectada: só o catálogo do motor, e o teste fica indisponível.${qualquer}`;
  }
}

// ─── O modal ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Escopo = { tipo: 'provedor'; provedorId: string; nome: string } | { tipo: 'todos' };
type Mostrar = 'todos' | 'novos' | 'servidos';
const MOSTRAR: Array<[Mostrar, string]> = [
  ['todos', 'Todos'],
  ['novos', 'Não servidos'],
  ['servidos', 'Servidos'],
];

/** Botão "Buscar modelos" + o modal. Abrir é o que carrega a lista (uma chamada por abertura). */
export function BuscadorDeModelos({
  escopo,
  podeAcrescentar,
  aoAcrescentar,
  rotulo = 'Buscar modelos',
  classeDoBotao = 'btn',
  contaInicial = null,
}: {
  escopo: Escopo;
  podeAcrescentar: boolean;
  /** Avisa quem abriu (o cartão do provedor põe o modelo na lista dele). */
  aoAcrescentar?: (provedorId: string, modelo: ModeloEncontrado) => void;
  rotulo?: string;
  classeDoBotao?: string;
  /** Conta já escolhida por quem abriu (o seletor do cartão): o modal abre nela. */
  contaInicial?: string | null;
}) {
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
    avisar(r.dados.jaServido ? `${modelo.id} já estava servido.` : `${modelo.id} acrescentado: já vale para as próximas requisições.`);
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
      ? 'id digitado: teste antes de acrescentar'
      : [m.nome, m.servico ? ROTULO_DO_SERVICO[m.servico] : null, m.contexto ? `${tokens(m.contexto)} de contexto` : null, ORIGEM[m.origem], m.removido ? 'removido deste provedor' : null]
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
              Servido
            </span>
          ) : podeAcrescentar ? (
            <button type="button" className="btn btn--sm btn--primary" disabled={acrescentando[chave]} onClick={() => void acrescentar(g.provedorId, m)} aria-label={`Acrescentar ${m.id}`}>
              <Icone nome="plus" />
              {acrescentando[chave] ? 'Acrescentando…' : 'Acrescentar'}
            </button>
          ) : null}
        </div>
      </li>
    );
  }

  const titulo = escopo.tipo === 'provedor' ? `Modelos de ${escopo.nome}` : 'Buscar modelos nos provedores';

  return (
    <>
      <button type="button" className={classeDoBotao} onClick={abrir}>
        <Icone nome="search" />
        {rotulo}
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} classe="dlg dlg--wide" rotuloId="dlg-buscar-modelos">
        <header className="dlg__head">
          <div className="grow">
            <h2 id="dlg-buscar-modelos">{titulo}</h2>
            <p>O que o provedor lista agora, somado ao catálogo do motor. Testar manda “ping” pedindo 1 token pela conta escolhida.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" aria-label="Fechar" onClick={() => setAberto(false)}>
            <Icone nome="x" />
          </button>
        </header>
        <div className="dlg__body">
          <div className="filters">
            <div className="busca-modelos__campo">
              <label className="input-affix grow">
                <Icone nome="search" />
                <span className="sr-only">Buscar modelo</span>
                <input
                  className="input input--mono"
                  value={busca}
                  onChange={(e) => setBusca(e.currentTarget.value)}
                  placeholder="id ou nome do modelo"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <button type="button" className="btn btn--ghost btn--icon" aria-label="Perguntar a lista ao provedor de novo" title="Perguntar a lista ao provedor de novo" onClick={atualizar} disabled={carregando}>
                <Icone nome="refresh" />
              </button>
            </div>
            {escopo.tipo === 'todos' && grupos && grupos.length > 1 ? (
              <select className="select" aria-label="Provedor" value={filtro} onChange={(e) => setFiltro(e.currentTarget.value)}>
                <option value="">Todos os provedores</option>
                {grupos.map((g) => (
                  <option key={g.provedorId} value={g.provedorId}>
                    {g.nome}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <div className="row row-wrap busca-modelos__opcoes">
            <div className="seg" role="radiogroup" aria-label="Quais modelos mostrar">
              {MOSTRAR.map(([k, r]) => (
                <label key={k}>
                  <input type="radio" name="busca-mostrar" checked={mostrar === k} onChange={() => setMostrar(k)} />
                  {r}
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
                Perguntando a lista aos provedores…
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
            <Vazio icone="alert" titulo="Não foi possível buscar os modelos" texto={erro}>
              <button type="button" className="btn" onClick={() => void carregarTudo()}>
                <Icone nome="refresh" />
                Tentar de novo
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
                      <p className="t-xs t-muted">{textoAoVivo(g.aoVivo, g.repassaModelos, g === unico)}</p>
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
                <Vazio icone="search" titulo="Nenhum modelo encontrado" texto={!termo ? 'Nenhum modelo nesta lista.' : unico ? 'Confira o id: ele não tem espaço.' : 'Confira o id. Para um id que nenhuma lista tem, escolha o provedor no filtro e digite o id completo.'} />
              ) : null}
              {total > LIMITE_DE_LINHAS ? (
                <p className="t-xs t-muted">
                  Mostrando {LIMITE_DE_LINHAS} de {total}. Digite parte do id para afinar.
                </p>
              ) : null}
            </div>
          )}
        </div>
        <footer className="dlg__foot">
          <span className="t-xs t-muted push">{podeAcrescentar ? 'Acrescentar grava na hora: o modelo entra na lista servida do provedor.' : 'Acrescentar pede o papel de quem edita o roteamento.'}</span>
          <button type="button" className="btn" onClick={() => setAberto(false)}>
            Fechar
          </button>
        </footer>
      </Dialogo>
    </>
  );
}
