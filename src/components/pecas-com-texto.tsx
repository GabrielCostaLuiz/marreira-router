'use client';
// As peças de `pecas.tsx` que escrevem PALAVRA ou número no idioma da tela. São de cliente porque leem o idioma do
// contexto, e servem igual a página de servidor e a componente de cliente (um componente de servidor que lê o idioma do
// pedido não pode ser usado dentro de um de cliente). Só recebem dado que atravessa a fronteira: nunca função.
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasPecas } from '@/i18n/pecas';
import type { EstadoDaConta as Status, EstadoDoCircuito as Circuito } from '@/lib/rotulos';
import { Estado, Lampada } from './pecas';

export function EstadoDaConta({ status, volta }: { status: Status; volta?: string | null }) {
  const { ESTADO_DA_CONTA } = useRotulos();
  const t = useTextos(textosDasPecas);
  const e = ESTADO_DA_CONTA[status] ?? ESTADO_DA_CONTA.ok;
  return (
    <Estado lamp={e.lamp} pulsando={status === 'cooldown'}>
      {e.rotulo}
      {status === 'cooldown' && volta ? <span className="t-faint"> · {t.estado.volta(volta)}</span> : null}
    </Estado>
  );
}

/**
 * Os modelos em espera numa conta que segue servindo os outros (cota ou acesso negado num modelo só). O erro que a pôs
 * em espera fica no `title`.
 */
export function EsperasDosModelos({ esperas, agora }: { esperas: Record<string, { ate: number; erro: string }>; agora: number }) {
  const t = useTextos(textosDasPecas);
  const { daqui } = useFormato();
  const itens = Object.entries(esperas).filter(([, e]) => e.ate > agora);
  if (!itens.length) return null;
  return (
    <ul className="stack-1 t-xs">
      {itens.map(([modelo, e]) => (
        <li key={modelo} title={e.erro}>
          <Estado lamp="hold">
            <span className="t-mono">{modelo}</span>
            <span className="t-faint"> {t.estado.modeloEmEspera(daqui(e.ate, agora))}</span>
          </Estado>
        </li>
      ))}
    </ul>
  );
}

/** `comNome`: "Circuito aberto" em vez de só "Aberto" (fora de uma coluna chamada Circuito). */
export function EstadoDoCircuito({ circuito, comNome }: { circuito: Circuito; comNome?: boolean }) {
  const { CIRCUITO } = useRotulos();
  const t = useTextos(textosDasPecas);
  const c = CIRCUITO[circuito] ?? CIRCUITO.closed;
  return (
    <span className="status" title={c.descricao}>
      <Lampada tipo={c.lamp} />
      {comNome ? t.estado.circuito(c.rotulo) : c.rotulo}
    </span>
  );
}

/** Medidor de cota ou orçamento: rótulo, porcentagem, o lado direito (renova em…, teto…) e, embaixo, o detalhe em números. */
export function Medidor({ rotulo, usado, direita, titulo, detalhe }: { rotulo: string; usado: number; direita?: string; titulo?: string; detalhe?: string }) {
  const { pct } = useFormato();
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

/** A palavra que o leitor de tela ouve enquanto a tela carrega (`TelaCarregando`, em `esqueleto.tsx`). */
export function AvisoDeCarregando() {
  return <>{useTextos(textosDasPecas).carregando}</>;
}

/** O nome (só para leitor de tela) da coluna do menu "…" no esqueleto de tabela. */
export function NomeDaColunaDeAcoes() {
  return <>{useTextos(textosComuns).acoes}</>;
}
