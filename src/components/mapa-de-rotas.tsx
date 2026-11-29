'use client';
// Mapa "Por onde o tráfego está indo" (o `MR.routemap` do protótipo): diagrama mímico em SVG, com as classes `rm-*` do
// CSS dele. Trilho aceso = requisições nas últimas 24 h (com "pacotes" andando; some com movimento reduzido). Foco num
// nó (mouse ou teclado) acende só a rota dele; clique abre a chave, o combo ou o provedor.
import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { useFormato, useRotulos, useTextos } from '@/i18n/cliente';
import { textosComuns } from '@/i18n/comum';
import { textosDasPecas } from '@/i18n/pecas';
import { COLUNAS as X, DIRETO, ligadosA, montarMapa, type DadosDoMapa, type NoDoMapa } from '@/lib/mapa-de-rotas';

const LAMPADA = { ok: 'var(--go)', warn: 'var(--caution)', cooldown: 'var(--hold)', error: 'var(--stop)', paused: 'var(--off)' } as const;

const cortar = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function destino(n: NoDoMapa): string {
  if (n.coluna === 0) return `/chaves/${n.id}`;
  if (n.coluna === 1) return n.id === DIRETO ? '/simulador' : `/combos/${encodeURIComponent(n.id)}`;
  return `/provedores/${n.conta.provedorId}`;
}

export function MapaDeRotas({ dados }: { dados: DadosDoMapa }) {
  const t = useTextos(textosDasPecas).mapa;
  const { estagio } = useTextos(textosComuns).plural;
  const { plural } = useFormato();
  const { ESTADO_DA_CONTA } = useRotulos();
  const mapa = useMemo(() => montarMapa(dados, { ...t, pedidos: (n) => plural(n, ...t.pedido), estagios: (n) => plural(n, ...estagio) }), [dados, t, estagio, plural]);
  const prefixo = useId().replace(/:/g, '');
  const [foco, setFoco] = useState<string | null>(null);
  const ligados = foco ? ligadosA(foco, mapa) : null;
  const focoEmChave = foco ? mapa.nos.find((n) => n.id === foco)?.coluna === 0 : false;
  const acesa = (de: string, para: string) => !!ligados && (de === foco || para === foco || (focoEmChave && ligados.has(de) && ligados.has(para)));
  const eventos = (id: string) => ({ onMouseEnter: () => setFoco(id), onMouseLeave: () => setFoco(null), onFocus: () => setFoco(id), onBlur: () => setFoco(null) });

  return (
    <svg className={`routemap${foco ? ' is-focus' : ''}`} viewBox={`0 0 1000 ${mapa.altura}`} width="100%" role="img" aria-label={t.descricao}>
      <text x={X.chaveE} y={16} className="rm-head">
        {t.entrada}
      </text>
      <text x={X.meioE} y={16} className="rm-head">
        {t.decisao}
      </text>
      <text x={X.contaE} y={16} className="rm-head">
        {t.saida}
      </text>

      <g className="rm-edges">
        {mapa.arestas.map((a, i) => (
          <path key={`${a.de}>${a.para}`} id={`${prefixo}-e${i}`} className={`rm-edge rm-edge--${a.classe}${acesa(a.de, a.para) ? ' is-hl' : ''}`} d={a.d} strokeWidth={a.largura.toFixed(2)} />
        ))}
      </g>
      <g className="rm-packets">
        {mapa.arestas.flatMap((a, i) => {
          if (a.classe !== 'live') return [];
          const quantos = a.n > 10 ? 2 : 1;
          const dur = 3.8 - Math.min(1.6, a.n / 12);
          return Array.from({ length: quantos }, (_, k) => (
            <circle key={`${a.de}>${a.para}#${k}`} className={`rm-packet${acesa(a.de, a.para) ? ' is-hl' : ''}`} r={2.6}>
              <animateMotion dur={`${dur.toFixed(2)}s`} begin={`-${((i * 0.37 + (k * dur) / quantos) % dur).toFixed(2)}s`} repeatCount="indefinite" rotate="auto">
                <mpath href={`#${prefixo}-e${i}`} />
              </animateMotion>
            </circle>
          ));
        })}
      </g>

      {mapa.grupos.map((g) => {
        const x = X.contaD + 10;
        return (
          <g key={`${g.sigla}-${g.y0}`}>
            <path d={`M${x} ${g.y0 + 2} h5 V${g.y1} h-5`} className="rm-bracket" />
            <text x={x + 12} y={(g.y0 + g.y1) / 2 + 4} className="rm-prov">
              {g.sigla}
            </text>
          </g>
        );
      })}

      <g className="rm-nodes">
        {mapa.nos.map((n) => {
          const hl = ligados?.has(n.id) ? ' is-hl' : '';
          if (n.coluna === 0) {
            return (
              <Link key={n.id} href={destino(n)} className={`rm-node${hl}`} aria-label={t.chave(n.rotulo)} {...eventos(n.id)}>
                <rect x={X.chaveE} y={n.y - 21} width={X.chaveD - X.chaveE} height={42} rx={6} className="rm-box" />
                <text x={X.chaveE + 14} y={n.y - 3} className="rm-t">
                  {cortar(n.rotulo, 27)}
                </text>
                <text x={X.chaveE + 14} y={n.y + 12} className="rm-s">
                  {n.sub}
                </text>
                <circle cx={X.chaveD} cy={n.y} r={4} className="rm-port" />
              </Link>
            );
          }
          if (n.coluna === 1) {
            return (
              <Link key={n.id} href={destino(n)} className={`rm-node rm-node--${n.tipo === 'combo' ? 'combo' : 'direct'}${hl}`} aria-label={n.rotulo} {...eventos(n.id)}>
                <rect x={X.meioE} y={n.y - 21} width={X.meioD - X.meioE} height={42} rx={6} className="rm-box" />
                {n.tipo === 'combo' ? <rect x={X.meioE} y={n.y - 21} width={3} height={42} rx={1.5} className="rm-accent" /> : null}
                <text x={X.meioE + 14} y={n.y - 3} className={`rm-t${n.tipo === 'combo' ? ' rm-mono' : ''}`}>
                  {cortar(n.rotulo, 26)}
                </text>
                <text x={X.meioE + 14} y={n.y + 12} className="rm-s">
                  {n.sub}
                </text>
                <path d={`M${X.meioE - 6} ${n.y} l6 -6 l6 6 l-6 6 z`} className="rm-switch" />
                <circle cx={X.meioD} cy={n.y} r={4} className="rm-port" />
              </Link>
            );
          }
          const c = n.conta;
          return (
            <Link key={n.id} href={destino(n)} className={`rm-node${hl}`} aria-label={t.conta(c.ref, ESTADO_DA_CONTA[c.status].rotulo)} {...eventos(n.id)}>
              <rect x={X.contaE} y={n.y - 12} width={X.contaD - X.contaE} height={24} rx={4} className="rm-box rm-box--acc" />
              <circle cx={X.contaE + 13} cy={n.y} r={4.2} fill={LAMPADA[c.status]} className={`rm-lamp${c.status === 'cooldown' ? ' rm-lamp--pulse' : ''}`} />
              <text x={X.contaE + 25} y={n.y + 4} className="rm-t rm-mono rm-t--sm">
                {cortar(c.ref, 22)}
              </text>
              {c.cotaPct !== null ? (
                <text x={X.contaD - 9} y={n.y + 4} textAnchor="end" className="rm-s">
                  {Math.round(c.cotaPct)}%
                </text>
              ) : null}
              <circle cx={X.contaE} cy={n.y} r={3.2} className="rm-port" />
            </Link>
          );
        })}
      </g>
    </svg>
  );
}
