// Esqueletos do painel: a peça base (`Osso`) e um esqueleto por TIPO de seção (leituras, cartão, tabela, campos,
// abas). Cada um usa as MESMAS classes da seção real (`readouts`, `card`, `table`, `field`…): a grade, o respiro e as
// quebras responsivas saem do mesmo CSS, e o conteúdo entra no lugar sem pulo. O que é texto fixo da tela (rótulo de
// leitura, título de cartão, cabeçalho de coluna) aparece de verdade; só o que vem do banco vira osso.
import { Fragment, type ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './icone';
import { CabecalhoDaPagina, Cartao } from './pecas';
import { AvisoDeCarregando, NomeDaColunaDeAcoes } from './pecas-com-texto';

type Medida = string | number;

/** Barra animada no lugar de um texto. Herda a fonte do pai, então ocupa a mesma linha que o texto ocuparia. */
export function Osso({ largura = '100%', altura, bloco, redondo }: { largura?: Medida; altura?: Medida; bloco?: boolean; redondo?: boolean }) {
  const classe = `sk${bloco ? ' sk--bloco' : ''}${redondo ? ' sk--redondo' : ''}${altura !== undefined ? ' sk--fixo' : ''}`;
  return <span className={classe} style={{ width: largura, height: altura }} aria-hidden="true" />;
}

/** A tela carregando: a mesma raiz das páginas (`.stack-6`), avisando o leitor de tela. */
export function TelaCarregando({ children }: { children: ReactNode }) {
  return (
    <div className="stack-6" aria-busy="true">
      <span className="sr-only" role="status">
        <AvisoDeCarregando />
      </span>
      {children}
    </div>
  );
}

/** Cabeçalho da tela: o texto fixo sai igual ao da página; o que depende do banco (o nome do item) vira osso. */
export function EsqueletoDeCabecalho({ sobretitulo, titulo, descricao, acoes }: { sobretitulo?: string; titulo?: string; descricao?: ReactNode | 'osso'; acoes?: ReactNode }) {
  return (
    <CabecalhoDaPagina
      sobretitulo={sobretitulo}
      titulo={titulo ?? <Osso largura="14ch" />}
      descricao={descricao === 'osso' ? <Osso largura="52ch" /> : descricao}
      acoes={acoes}
    />
  );
}

/** Uma leitura (`.readout`): rótulo fixo, valor e linha de apoio em osso. */
/** `meta`: texto fixo da linha de apoio (quando não depende do banco), `false` para nenhuma; sem ela, um osso. */
export type LeituraEsqueleto = { rotulo: string; icone?: NomeDoIcone; meta?: boolean | string; spark?: boolean };

export function EsqueletoDeLeituras({ leituras }: { leituras: LeituraEsqueleto[] }) {
  return (
    <section className="readouts">
      {leituras.map((l) => (
        <div key={l.rotulo} className="readout">
          <span className="t-label">
            {l.icone && <Icone nome={l.icone} />}
            {l.rotulo}
          </span>
          <span className="readout__value">
            <Osso largura="45%" />
          </span>
          {l.meta !== false && <span className="readout__meta">{typeof l.meta === 'string' ? l.meta : <Osso largura="70%" />}</span>}
          {l.spark && (
            <div className="readout__spark">
              <Osso bloco altura={30} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

/** Linhas de texto em osso, com larguras alternadas para não parecer um bloco só. */
export function EsqueletoDeLinhas({ quantidade, larguras = ['92%', '78%', '85%', '64%'] }: { quantidade: number; larguras?: string[] }) {
  return (
    <>
      {Array.from({ length: quantidade }, (_, i) => (
        <p key={i}>
          <Osso largura={larguras[i % larguras.length]} />
        </p>
      ))}
    </>
  );
}

/** Coluna de tabela: o rótulo de verdade; `num` alinha à direita como na página; `acoes` é a coluna do menu "…". */
export type ColunaEsqueleto = string | { rotulo: string; num?: boolean; acoes?: boolean };

/**
 * Tabela (`.table`) com os cabeçalhos de coluna de verdade e linhas em osso. `celula` desenha uma célula especial
 * (selo + nome em duas linhas, estado com lâmpada…); sem ela, a célula é um osso de largura alternada.
 */
export function EsqueletoDeTabela({ colunas, linhas = 6, celula, classe = 'table', semEnvelope }: { colunas: ColunaEsqueleto[]; linhas?: number; celula?: (coluna: number, linha: number) => ReactNode; classe?: string; semEnvelope?: boolean }) {
  const larguras = ['72%', '58%', '84%', '46%', '66%'];
  const cols = colunas.map((c) => (typeof c === 'string' ? { rotulo: c } : c));
  const tabela = (
    <table className={classe}>
      <thead>
        <tr>
          {cols.map((c, i) => (
            <th key={i} className={c.num ? 'num' : undefined}>
              {c.acoes ? <span className="sr-only"><NomeDaColunaDeAcoes /></span> : c.rotulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: linhas }, (_, l) => (
          <tr key={l}>
            {cols.map((c, i) => (
              <td key={i} className={c.acoes ? 'min' : c.num ? 'num' : undefined}>
                {celula?.(i, l) ?? (c.acoes ? <Osso largura={32} altura={32} redondo /> : <Osso largura={c.num ? '5ch' : larguras[(l + i) % larguras.length]} />)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return semEnvelope ? tabela : <div className="table-wrap">{tabela}</div>;
}

/** Selo de status (`.badge`, 22 px de altura). */
export function OssoDeSelo({ largura = 64 }: { largura?: Medida }) {
  return <Osso largura={largura} altura={22} redondo />;
}

/** Cartão (`.card`) com o título de verdade e o corpo que a seção desenhar. */
export function EsqueletoDeCartao({ titulo, descricao, acoes, corpo, children, rodape }: { titulo?: ReactNode; descricao?: ReactNode; acoes?: ReactNode; corpo?: 'normal' | 'colado'; children: ReactNode; rodape?: ReactNode }) {
  return (
    <Cartao titulo={titulo} descricao={descricao} acoes={acoes} corpo={corpo} rodape={rodape}>
      {children}
    </Cartao>
  );
}

/** Campo de formulário: o rótulo de verdade; `dica` = linhas da dica embaixo; `area` = caixa de texto alta. */
export type CampoEsqueleto = string | { rotulo: string; dica?: number; area?: boolean };

/** Campos (`.field`): rótulo fixo, a caixa com a altura do `.input` e a dica em osso, linha por linha. */
export function EsqueletoDeCampos({ campos }: { campos: CampoEsqueleto[] }) {
  return (
    <>
      {campos.map((c) => {
        const campo = typeof c === 'string' ? { rotulo: c } : c;
        return (
          <div key={campo.rotulo} className="field">
            <span className="field__label">{campo.rotulo}</span>
            <span className={`sk-campo${campo.area ? ' sk-campo--area' : ''}`} aria-hidden="true" />
            {campo.dica ? (
              <span className="field__hint">
                {Array.from({ length: campo.dica }, (_, i) => (
                  <Fragment key={i}>
                    {i > 0 && <br />}
                    <Osso largura={i === campo.dica! - 1 ? '55%' : '96%'} />
                  </Fragment>
                ))}
              </span>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

/** Botão no lugar de um botão real que depende de dado (ou de permissão): mesmo tamanho, sem texto. */
export function EsqueletoDeBotao({ largura = 120, pequeno }: { largura?: Medida; pequeno?: boolean }) {
  return <span className={`sk sk--botao${pequeno ? ' sk--botao-sm' : ''}`} style={{ width: largura }} aria-hidden="true" />;
}

/** Controle segmentado (`.seg`) com as opções de verdade; `ativa` marca a que a página abre por padrão. */
export function EsqueletoDeSeg({ opcoes, ativa = 0 }: { opcoes: string[]; ativa?: number }) {
  return (
    <div className="seg" aria-hidden="true">
      {opcoes.map((o, i) => (
        <button key={o} type="button" tabIndex={-1} aria-pressed={i === ativa}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** Abas (`.tabs`) com os rótulos de verdade; a contagem que vem do banco (o selo ao lado) vira osso. */
export function EsqueletoDeAbas({ abas, ativa = 0, comContagem, rotulo }: { abas: ReactNode[]; ativa?: number; comContagem?: boolean; rotulo: string }) {
  return (
    <nav className="tabs" aria-label={rotulo}>
      {abas.map((a, i) => (
        <span key={i} className="tab" aria-current={i === ativa ? 'page' : undefined}>
          {a}
          {comContagem && <Osso largura={22} altura={20} redondo />}
        </span>
      ))}
    </nav>
  );
}
