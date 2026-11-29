// Moldura do cartão "Por onde o tráfego está indo" (título, legenda e rodapé são fixos): a Visão geral põe o mapa
// dentro; o esqueleto da tela, um bloco no lugar dele.
import type { ReactNode } from 'react';
import { Icone } from '@/components/icone';
import { Lampada } from '@/components/pecas';
import { textosDoInicio } from '@/i18n/inicio';
import { rico } from '@/i18n/rico';
import { rotulosDoPedido, textosDe } from '@/i18n/servidor';

/** A legenda é a lista dos estados de conta: o nome e a cor de cada um vêm dos rótulos. */
const LEGENDA = ['ok', 'warn', 'cooldown', 'error', 'paused'] as const;

export async function CartaoDoMapa({ children }: { children: ReactNode }) {
  const [textos, { ESTADO_DA_CONTA }] = await Promise.all([textosDe(textosDoInicio), rotulosDoPedido()]);
  const t = textos.mapa;
  return (
    <section className="card routemap-card">
      <div className="card__head">
        <div className="card__title">
          <h2>{t.titulo}</h2>
          <p>{t.texto}</p>
        </div>
        <div className="legend" aria-label={t.legenda}>
          {LEGENDA.map((estado) => (
            <span key={estado}>
              <Lampada tipo={ESTADO_DA_CONTA[estado].lamp} />
              {ESTADO_DA_CONTA[estado].rotulo}
            </span>
          ))}
        </div>
      </div>
      <div className="card__body routemap-wrap">
        <div id="routemap">{children}</div>
      </div>
      <div className="card__foot">
        <Icone nome="info" />
        <span>{rico(t.rodape)}</span>
      </div>
    </section>
  );
}
