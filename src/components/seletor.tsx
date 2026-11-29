'use client';
// O dropdown do painel: o ÚNICO lugar que faz o papel de <select> e de <datalist> (o guard `seletor.test.ts` reprova os
// dois fora daqui). Botão com o valor atual e uma lista ancorada nele.
//
// Overlay pequeno: não trava a rolagem, não põe fundo na tela e não usa portal. O painel é `position: fixed`, com a
// posição calculada pelo botão: dentro de modal (`.dlg__body` rola) e de tabela (`.table-wrap` rola) um painel
// `absolute` saía cortado. Ele acompanha a rolagem e o redimensionamento, e fecha por clique fora, Esc, Tab ou escolha.
//
// Formulário: com `name`, o valor vai num campo escondido que o `FormData` lê. Campo escondido é barrado da validação
// nativa, então o obrigatório segue o contrato do `camposFaltando` (`formulario.ts`): `aria-required="true"` e
// `data-valid` no BOTÃO, que é para onde a lista do que falta leva o foco.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTextos } from '@/i18n/cliente';
import { textosDoSeletor } from '@/i18n/seletor';
import { Icone } from './icone';
import { linhasPara, mover, opcoesDe, porDigitacao, posicaoDoPainel, primeira, ultima, type ItensDoSeletor, type OpcaoDoSeletor, type PosicaoDoPainel } from './seletor-lista';

// As funções que montam opções (`opcoesSimples`, `opcoesDoMapa`, `itensDasFontes`) se importam de `./seletor-lista`:
// reexportadas daqui virariam referência de cliente, e componente de servidor não consegue chamá-las.
export type { GrupoDoSeletor, ItensDoSeletor, OpcaoDoSeletor } from './seletor-lista';

/** Acima disto a lista ganha campo de busca sozinha. */
const BUSCA_A_PARTIR_DE = 8;
const ALTURA_DESEJADA = 340;
const PAGINA = 8;

export type PropsDoSeletor = {
  opcoes: ItensDoSeletor;
  /** Controlado: o valor atual. */
  valor?: string;
  /** Não controlado (formulário lido pelo `FormData`): o valor com que nasce e para o qual o `reset()` volta. */
  valorInicial?: string;
  aoMudar?: (valor: string) => void;
  id?: string;
  name?: string;
  /** Nome acessível, quando não há `<label htmlFor>` apontando para o `id`. */
  rotulo?: string;
  /** O que o botão mostra sem nada escolhido. */
  vazio?: string;
  obrigatorio?: boolean;
  desabilitado?: boolean;
  tamanho?: 'sm';
  /** Valor em fonte monoespaçada (id de modelo, de combo). */
  mono?: boolean;
  /** Classe a mais no elemento de fora (`grow`, numa linha flex). */
  classe?: string;
  /** Campo de busca na lista. Sem dizer, aparece acima de 8 opções. */
  comBusca?: boolean;
  /** Aceita um valor que não está na lista: a busca vira "Usar <texto>". */
  valorLivre?: boolean;
  /** Com `valorLivre`: o maior texto que dá para digitar. */
  tamanhoMaximo?: number;
};

export function Seletor({ opcoes, valor, valorInicial, aoMudar, id, name, rotulo, vazio, obrigatorio, desabilitado, tamanho, mono, classe, comBusca, valorLivre, tamanhoMaximo }: PropsDoSeletor) {
  const t = useTextos(textosDoSeletor);
  const idGerado = useId();
  const listaId = `${idGerado}-lista`;
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const campoDeBusca = useRef<HTMLInputElement>(null);
  // A largura do conteúdo, medida uma vez ao abrir: travada, a lista não muda de largura enquanto a busca filtra.
  const larguraNatural = useRef(0);

  const [interno, setInterno] = useState(valorInicial ?? '');
  const atual = valor ?? interno;
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [ativa, setAtiva] = useState(-1);
  const [posicao, setPosicao] = useState<PosicaoDoPainel | null>(null);

  const todas = useMemo(() => opcoesDe(opcoes), [opcoes]);
  const temBusca = comBusca ?? (valorLivre || todas.length > BUSCA_A_PARTIR_DE);
  const linhas = useMemo(() => linhasPara(opcoes, temBusca ? busca : ''), [opcoes, busca, temBusca]);
  const visiveis = useMemo(() => linhas.flatMap((l) => (l.tipo === 'opcao' ? [l.opcao] : [])), [linhas]);
  // "Usar <texto>": só quando o texto não é exatamente o valor de uma opção.
  const livre = valorLivre && busca.trim() && !todas.some((o) => o.valor === busca.trim()) ? busca.trim() : null;
  const total = visiveis.length + (livre ? 1 : 0);
  const escolhida = todas.find((o) => o.valor === atual);

  const fechar = useCallback((devolverOFoco: boolean) => {
    setAberto(false);
    setPosicao(null);
    setBusca('');
    larguraNatural.current = 0;
    if (devolverOFoco) botao.current?.focus({ preventScroll: true });
  }, []);

  /** Por onde o teclado começa numa busca: a primeira que dá para escolher; sem nenhuma, a linha "Usar <texto>". */
  const ativaPara = (texto: string) => {
    const acham = linhasPara(opcoes, texto).flatMap((l) => (l.tipo === 'opcao' ? [l.opcao] : []));
    const primeiraQueServe = primeira(acham);
    return primeiraQueServe >= 0 ? primeiraQueServe : acham.length;
  };

  function abrir(buscaInicial = '') {
    if (desabilitado || aberto) return;
    setBusca(buscaInicial);
    // Sem busca, a lista abre na opção que já está escolhida.
    const naLista = todas.findIndex((o) => o.valor === atual && !o.indisponivel);
    setAtiva(buscaInicial ? ativaPara(buscaInicial) : naLista >= 0 ? naLista : primeira(todas));
    setAberto(true);
  }

  function escolher(indice: number) {
    const opcao = visiveis[indice];
    const novo = indice === visiveis.length && livre ? livre : opcao && !opcao.indisponivel ? opcao.valor : null;
    if (novo === null) return;
    if (valor === undefined) setInterno(novo);
    if (novo !== atual) aoMudar?.(novo);
    fechar(true);
  }

  // Onde o painel fica: medido antes da pintura (sem piscar no canto).
  const posicionar = useCallback(() => {
    const b = botao.current;
    const p = painel.current;
    if (!b || !p) return;
    const caixa = b.getBoundingClientRect();
    // O botão saiu da tela (a página ou o modal rolou): o painel não fica solto no ar.
    if (caixa.bottom < 0 || caixa.top > window.innerHeight) return fechar(false);
    if (!larguraNatural.current) larguraNatural.current = p.offsetWidth;
    const nova = posicaoDoPainel(caixa, { largura: window.innerWidth, altura: window.innerHeight }, { largura: larguraNatural.current, alturaDesejada: ALTURA_DESEJADA });
    // A rolagem dispara isto a cada quadro: só redesenha se o painel mudou de lugar.
    setPosicao((antes) => (antes && antes.left === nova.left && antes.top === nova.top && antes.bottom === nova.bottom && antes.maxHeight === nova.maxHeight && antes.largura === nova.largura ? antes : nova));
  }, [fechar]);

  useLayoutEffect(() => {
    if (aberto) posicionar();
  }, [aberto, posicionar]);

  useEffect(() => {
    if (!aberto) return;
    let quadro = 0;
    const reposicionar = (e: Event) => {
      // A rolagem da própria lista não muda o lugar do painel.
      if (e.type === 'scroll' && painel.current?.contains(e.target as Node)) return;
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(posicionar);
    };
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) fechar(false);
    };
    document.addEventListener('mousedown', fora);
    // Captura: a rolagem de um modal ou de uma tabela não borbulha até a janela.
    window.addEventListener('scroll', reposicionar, true);
    window.addEventListener('resize', reposicionar);
    window.visualViewport?.addEventListener('resize', reposicionar);
    const campo = campoDeBusca.current;
    if (campo) {
      campo.focus({ preventScroll: true });
      // Aberto pela primeira letra digitada no botão: o cursor fica depois dela.
      campo.setSelectionRange(campo.value.length, campo.value.length);
    }
    return () => {
      cancelAnimationFrame(quadro);
      document.removeEventListener('mousedown', fora);
      window.removeEventListener('scroll', reposicionar, true);
      window.removeEventListener('resize', reposicionar);
      window.visualViewport?.removeEventListener('resize', reposicionar);
    };
  }, [aberto, fechar, posicionar]);

  // A opção ativa sempre à vista (a lista tem rolagem própria).
  useEffect(() => {
    if (aberto && posicao && ativa >= 0) painel.current?.querySelector(`[data-indice="${ativa}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [aberto, ativa, posicao]);

  // `form.reset()` não alcança estado do React: o valor volta ao inicial junto com os outros campos.
  useEffect(() => {
    const form = botao.current?.form;
    if (!form || valor !== undefined) return;
    const voltar = () => setInterno(valorInicial ?? '');
    form.addEventListener('reset', voltar);
    return () => form.removeEventListener('reset', voltar);
  }, [valor, valorInicial]);

  // Digitar para saltar, na lista sem busca: as letras se acumulam por meio segundo.
  const digitado = useRef({ texto: '', em: 0 });

  function tecla(e: KeyboardEvent<HTMLElement>) {
    const naBusca = e.currentTarget === campoDeBusca.current;
    const imprimivel = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!aberto) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        abrir();
      } else if (imprimivel && temBusca) {
        // Começar a digitar com o foco no botão abre já buscando, como o <select> nativo salta para a letra.
        e.preventDefault();
        abrir(e.key);
      }
      return;
    }
    if (e.key === 'Escape') {
      // Dentro de um modal, o Esc fecharia o modal junto: aqui ele fecha só a lista.
      e.preventDefault();
      e.stopPropagation();
      return fechar(true);
    }
    if (e.key === 'Tab') return fechar(false);
    if (e.key === 'Enter') {
      // Sempre: Enter num campo dentro de <form> enviaria o formulário.
      e.preventDefault();
      return escolher(ativa);
    }
    const para = (indice: number) => {
      e.preventDefault();
      setAtiva(indice);
    };
    if (e.key === 'ArrowDown') return para(mover(visiveis, ativa, 1, total));
    if (e.key === 'ArrowUp') return para(mover(visiveis, ativa, -1, total));
    if (e.key === 'PageDown') return para(mover(visiveis, ativa, PAGINA, total));
    if (e.key === 'PageUp') return para(mover(visiveis, ativa, -PAGINA, total));
    // No campo de busca, Home, End e as letras são do texto.
    if (naBusca) return;
    if (e.key === 'Home') return para(primeira(visiveis));
    if (e.key === 'End') return para(ultima(visiveis));
    const agora = Date.now();
    const digitando = agora - digitado.current.em < 500;
    // Espaço escolhe, como no <select> nativo; no meio de uma digitação ("cota alta") é só mais uma letra.
    if (e.key === ' ' && !digitando) {
      e.preventDefault();
      return escolher(ativa);
    }
    if (imprimivel) {
      const texto = digitando ? digitado.current.texto + e.key : e.key;
      digitado.current = { texto, em: agora };
      para(porDigitacao(visiveis, texto, ativa));
    }
  }

  const idDaOpcao = (indice: number) => `${idGerado}-o${indice}`;
  const idAtivo = aberto && ativa >= 0 && ativa < total ? idDaOpcao(ativa) : undefined;
  // O valor que não está na lista aparece como veio: é o valor livre gravado, ou algo que deixou de existir.
  const mostrado = escolhida?.rotulo ?? (atual || null);

  return (
    <div
      ref={raiz}
      className={`seletor${aberto ? ' is-open' : ''}${classe ? ` ${classe}` : ''}`}
      onBlur={(e) => {
        // O foco saiu do componente (Tab, clique em outro campo): a lista não fica aberta sozinha.
        if (aberto && !e.currentTarget.contains(e.relatedTarget)) fechar(false);
      }}
    >
      <button
        ref={botao}
        type="button"
        id={id}
        // Mono é para identificador: a opção de valor vazio ("Nenhum", "Todas") é prosa.
        className={`select seletor__botao${tamanho === 'sm' ? ' select--sm' : ''}${mono && atual ? ' input--mono' : ''}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? listaId : undefined}
        aria-activedescendant={temBusca ? undefined : idAtivo}
        aria-label={rotulo}
        // Sem <label> visível, é por este nome que a lista do que falta chama o campo (`camposFaltando`).
        data-label={rotulo}
        aria-required={obrigatorio ? 'true' : undefined}
        data-valid={obrigatorio && atual ? '1' : undefined}
        disabled={desabilitado}
        onClick={() => (aberto ? fechar(false) : abrir())}
        onKeyDown={tecla}
        // Espaço num <button> clica ao SOLTAR a tecla: sem isto, escolher com espaço reabria a lista (Firefox).
        onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
      >
        {/* Identificador comprido (id de modelo) corta com reticências num campo estreito: o inteiro fica no `title`. */}
        <span className={`seletor__valor${mostrado ? '' : ' is-vazio'}`} title={mono && mostrado ? mostrado : undefined}>
          {mostrado ?? vazio ?? t.escolha}
        </span>
      </button>
      {name ? <input type="hidden" name={name} value={atual} disabled={desabilitado} /> : null}
      {aberto ? (
        <div
          ref={painel}
          className="seletor__painel"
          // Até a posição ser medida (antes da primeira pintura), o painel existe mas não aparece: no canto da janela,
          // para a largura do conteúdo ser medida sem aperto. Transparente, e não `visibility: hidden`: escondido assim
          // o campo de busca recusava o foco, que é pedido antes da medição.
          style={posicao ? { left: posicao.left, top: posicao.top, bottom: posicao.bottom, width: posicao.largura, maxHeight: posicao.maxHeight } : { left: 0, top: 0, opacity: 0, pointerEvents: 'none' }}
          // `mousedown` não tira o foco do botão nem da busca: é o foco que mantém a lista aberta e o teclado funcionando.
          onMouseDown={(e) => e.target !== campoDeBusca.current && e.preventDefault()}
        >
          {temBusca ? (
            <div className="seletor__busca">
              <Icone nome="search" />
              <input
                ref={campoDeBusca}
                className={mono ? 'input--mono' : undefined}
                role="combobox"
                aria-expanded
                aria-controls={listaId}
                aria-autocomplete="list"
                aria-activedescendant={idAtivo}
                aria-label={valorLivre ? `${t.buscar} ${t.digiteOutro}` : t.buscar}
                placeholder={valorLivre ? t.buscarOuDigitar : t.buscar}
                autoComplete="off"
                spellCheck={false}
                value={busca}
                maxLength={tamanhoMaximo}
                onChange={(e) => {
                  const texto = e.currentTarget.value;
                  setBusca(texto);
                  setAtiva(ativaPara(texto));
                }}
                onKeyDown={tecla}
              />
            </div>
          ) : null}
          <div className="seletor__lista" role="listbox" id={listaId} aria-label={rotulo}>
            {linhas.map((l) =>
              l.tipo === 'grupo' ? (
                <div key={`g-${l.rotulo}`} className="seletor__grupo" role="presentation">
                  {l.rotulo}
                </div>
              ) : (
                <Opcao key={`o-${l.opcao.valor}`} id={idDaOpcao(l.indice)} indice={l.indice} opcao={l.opcao} ativa={l.indice === ativa} escolhida={l.opcao.valor === atual} mono={mono} aoApontar={setAtiva} aoEscolher={escolher} />
              ),
            )}
            {livre ? (
              <div id={idDaOpcao(visiveis.length)} data-indice={visiveis.length} className={`seletor__opcao seletor__opcao--livre${ativa === visiveis.length ? ' is-ativa' : ''}`} role="option" aria-selected={false} onMouseMove={() => setAtiva(visiveis.length)} onClick={() => escolher(visiveis.length)}>
                <span className="seletor__texto">{t.usar(livre)}</span>
              </div>
            ) : null}
            {total === 0 ? <div className="seletor__nada">{t.nadaEncontrado}</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Opcao({ id, indice, opcao, ativa, escolhida, mono, aoApontar, aoEscolher }: { id: string; indice: number; opcao: OpcaoDoSeletor; ativa: boolean; escolhida: boolean; mono?: boolean; aoApontar: (indice: number) => void; aoEscolher: (indice: number) => void }) {
  const motivo = typeof opcao.indisponivel === 'string' ? opcao.indisponivel : null;
  return (
    <div
      id={id}
      data-indice={indice}
      className={`seletor__opcao${ativa ? ' is-ativa' : ''}`}
      role="option"
      aria-selected={escolhida}
      aria-disabled={opcao.indisponivel ? true : undefined}
      // `mousemove`, não `mouseenter`: a lista rolando embaixo do ponteiro parado não troca a opção ativa.
      onMouseMove={() => !opcao.indisponivel && !ativa && aoApontar(indice)}
      onClick={() => aoEscolher(indice)}
    >
      <span className="seletor__texto">
        <span className={mono && opcao.valor ? 't-mono' : undefined}>{opcao.rotulo}</span>
        {opcao.descricao || motivo ? <small>{motivo ?? opcao.descricao}</small> : null}
      </span>
      {escolhida ? <Icone nome="check" /> : null}
    </div>
  );
}
