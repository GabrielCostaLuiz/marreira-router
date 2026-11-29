// Peças de tela sem estado (as `MR.h.*` do protótipo): cabeçalho de página, leituras, lâmpada, selo de provedor,
// estado de conta, medidor, vazio, interruptor. Servem tanto a componente de servidor quanto de cliente.
import Image from 'next/image';
import type { ReactNode } from 'react';
import { rico } from '@/i18n/rico';
import { daqui, pct } from '@/lib/formato';
import { CIRCUITO, ESTADO_DA_CONTA, estadoDaRequisicao, type Lamp } from '@/lib/rotulos';
import { Icone, type NomeDoIcone } from './icone';

export function CabecalhoDaPagina({ sobretitulo, titulo, descricao, acoes }: { sobretitulo?: ReactNode; titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        {sobretitulo && <span className="eyebrow t-label">{sobretitulo}</span>}
        <h1>{titulo}</h1>
        {/* Descrição do dicionário é texto, e o trecho entre crases sai como código. */}
        {descricao && <p>{typeof descricao === 'string' ? rico(descricao) : descricao}</p>}
      </div>
      {acoes && <div className="page-head__actions">{acoes}</div>}
    </header>
  );
}

export function Leituras({ children }: { children: ReactNode }) {
  return <section className="readouts">{children}</section>;
}

export function Leitura({ rotulo, valor, meta, children }: { rotulo: string; valor: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  return (
    <div className="readout">
      <span className="t-label">{rotulo}</span>
      <span className="readout__value">{valor}</span>
      {meta && <span className="readout__meta">{meta}</span>}
      {children}
    </div>
  );
}

export function Lampada({ tipo, pulsando }: { tipo: Lamp; pulsando?: boolean }) {
  return <span className={`lamp lamp--${tipo}${pulsando ? ' lamp--pulse' : ''}`} aria-hidden="true" />;
}

export function Estado({ lamp, children, pulsando }: { lamp: Lamp; children: ReactNode; pulsando?: boolean }) {
  return (
    <span className="status">
      <Lampada tipo={lamp} pulsando={pulsando} />
      {children}
    </span>
  );
}

/** `logo`: caminho do logotipo (de `logoDoProvedor`); sem ele, o selo mostra a sigla na cor do provedor. */
export type SeloDoProvedor = { sigla: string; cor: string; nome: string; logo?: string | null };

/** Logotipo de 128 px num selo de 24 a 48 px: arquivo estático pequeno, sem passar pelo otimizador de imagem. */
const LADO_DO_LOGO = { sm: 24, lg: 48 } as const;

export function Selo({ selo, tamanho }: { selo: SeloDoProvedor; tamanho?: 'sm' | 'lg' }) {
  const classe = `mono-badge${tamanho ? ` mono-badge--${tamanho}` : ''}${selo.logo ? ' mono-badge--logo' : ''}`;
  const lado = tamanho ? LADO_DO_LOGO[tamanho] : 34;
  return (
    <span className={classe} style={{ ['--h' as string]: selo.cor }} aria-hidden="true">
      {selo.logo ? <Image src={selo.logo} alt="" width={lado} height={lado} unoptimized draggable={false} /> : selo.sigla}
    </span>
  );
}

export function EstadoDaConta({ status, volta }: { status: keyof typeof ESTADO_DA_CONTA; volta?: string | null }) {
  const e = ESTADO_DA_CONTA[status] ?? ESTADO_DA_CONTA.ok;
  return (
    <Estado lamp={e.lamp} pulsando={status === 'cooldown'}>
      {e.rotulo}
      {status === 'cooldown' && volta ? <span className="t-faint"> · volta {volta}</span> : null}
    </Estado>
  );
}

/**
 * Os modelos em espera numa conta que segue servindo os outros (cota ou acesso negado num modelo só). O erro que a pôs
 * em espera fica no `title`.
 */
export function EsperasDosModelos({ esperas, agora }: { esperas: Record<string, { ate: number; erro: string }>; agora: number }) {
  const itens = Object.entries(esperas).filter(([, e]) => e.ate > agora);
  if (!itens.length) return null;
  return (
    <ul className="stack-1 t-xs">
      {itens.map(([modelo, e]) => (
        <li key={modelo} title={e.erro}>
          <Estado lamp="hold">
            <span className="t-mono">{modelo}</span>
            <span className="t-faint"> em espera · volta {daqui(e.ate, agora)}</span>
          </Estado>
        </li>
      ))}
    </ul>
  );
}

/** `comNome`: "Circuito aberto" em vez de só "Aberto" (fora de uma coluna chamada Circuito). */
export function EstadoDoCircuito({ circuito, comNome }: { circuito: keyof typeof CIRCUITO; comNome?: boolean }) {
  const c = CIRCUITO[circuito] ?? CIRCUITO.closed;
  return (
    <span className="status" title={c.descricao}>
      <Lampada tipo={c.lamp} />
      {comNome ? `Circuito ${c.rotulo.toLowerCase()}` : c.rotulo}
    </span>
  );
}

export function SeloDeStatus({ status }: { status: number }) {
  const e = estadoDaRequisicao(status);
  const tipo = e.lamp === 'off' ? 'info' : e.lamp;
  return <span className={`badge badge--${tipo}`}>{e.rotulo}</span>;
}

/** Medidor de cota ou orçamento: rótulo, porcentagem, o lado direito (renova em…, teto…) e, embaixo, o detalhe em números. */
export function Medidor({ rotulo, usado, direita, titulo, detalhe }: { rotulo: string; usado: number; direita?: string; titulo?: string; detalhe?: string }) {
  const u = Math.min(100, Math.max(0, usado));
  const tipo = u >= 100 ? ' meter__fill--hold' : u >= 85 ? ' meter__fill--caution' : '';
  return (
    <div className="meter" title={titulo}>
      <div className="meter__label">
        <span>
          {rotulo} <b>{pct(u)}</b>
        </span>
        <span>{direita ?? ''}</span>
      </div>
      <div className="meter__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(u)} aria-label={rotulo}>
        <span className={`meter__fill${tipo}`} style={{ width: `${u}%` }} />
      </div>
      {detalhe ? <span className="t-xs t-faint">{detalhe}</span> : null}
    </div>
  );
}

export function Vazio({ icone, titulo, texto, children }: { icone: NomeDoIcone; titulo: string; texto: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icone nome={icone} />
      <strong>{titulo}</strong>
      <p>{texto}</p>
      {children}
    </div>
  );
}

/** Interruptor (checkbox estilizado). Não controlado: o valor sai pelo FormData do formulário. */
/** Sem `rotulo` visível (o texto está ao lado, fora do label), passe `rotuloAcessivel`: senão o leitor de tela lê só "caixa de seleção". */
export function Interruptor({ nome, ligado, rotulo, rotuloAcessivel, dica, aoMudar }: { nome: string; ligado: boolean; rotulo?: string; rotuloAcessivel?: string; dica?: string; aoMudar?: (ligado: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" name={nome} defaultChecked={ligado} aria-label={rotulo ? undefined : rotuloAcessivel} onChange={aoMudar ? (e) => aoMudar(e.currentTarget.checked) : undefined} />
      <span className="switch__track" />
      {rotulo && (
        <span className="switch__text">
          {rotulo}
          {dica && <small>{dica}</small>}
        </span>
      )}
    </label>
  );
}

export function Cartao({ titulo, descricao, acoes, children, rodape, corpo = 'normal' }: { titulo?: ReactNode; descricao?: ReactNode; acoes?: ReactNode; children: ReactNode; rodape?: ReactNode; corpo?: 'normal' | 'colado' }) {
  return (
    <section className="card">
      {(titulo || acoes) && (
        <header className="card__head">
          <div className="card__title">
            {titulo && <h2>{titulo}</h2>}
            {descricao && <p>{descricao}</p>}
          </div>
          {acoes}
        </header>
      )}
      <div className={corpo === 'colado' ? 'card__body card__body--flush' : 'card__body'}>{children}</div>
      {rodape && <div className="card__foot">{rodape}</div>}
    </section>
  );
}
