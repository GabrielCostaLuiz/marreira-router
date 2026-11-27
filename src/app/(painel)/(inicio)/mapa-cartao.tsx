// Moldura do cartão "Por onde o tráfego está indo" (título, legenda e rodapé são fixos): a Visão geral põe o mapa
// dentro; o esqueleto da tela, um bloco no lugar dele.
import type { ReactNode } from 'react';
import { Icone } from '@/components/icone';
import { Lampada } from '@/components/pecas';

const LEGENDA = [
  ['go', 'Ativa'],
  ['caution', 'Cota alta'],
  ['hold', 'Em espera'],
  ['stop', 'Com erro'],
  ['off', 'Pausada'],
] as const;

export function CartaoDoMapa({ children }: { children: ReactNode }) {
  return (
    <section className="card routemap-card">
      <div className="card__head">
        <div className="card__title">
          <h2>Por onde o tráfego está indo</h2>
          <p>Linha colorida: usada nas últimas 24 horas. Passe o mouse num item para ver só a rota dele; clique para abrir.</p>
        </div>
        <div className="legend" aria-label="Legenda">
          {LEGENDA.map(([lamp, rotulo]) => (
            <span key={lamp}>
              <Lampada tipo={lamp} />
              {rotulo}
            </span>
          ))}
        </div>
      </div>
      <div className="card__body routemap-wrap">
        <div id="routemap">{children}</div>
      </div>
      <div className="card__foot">
        <Icone nome="info" />
        <span>
          Cada conta aparece como <code>provedor@apelido</code>, o mesmo nome que uma chave usa para escolher contas: <code>cc/claude-opus-5-5@principal</code>.
        </span>
      </div>
    </section>
  );
}
