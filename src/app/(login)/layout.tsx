// Área de entrada (entrar, verificação em duas etapas, primeiro acesso): a arte de trilhos do protótipo à esquerda e
// o formulário numa folha à direita, com a troca de idioma embaixo. Nunca indexada.
import type { ReactNode } from 'react';
import { Marca } from '@/components/icone';
import { TrocaDeIdioma } from '@/components/troca-de-idioma';
import { textosDoLogin } from '@/i18n/login';
import { textosDe } from '@/i18n/servidor';
import { urlPublica } from '@/lib/url';
import '../estilos/login.css';

export const dynamic = 'force-dynamic';

export default async function LayoutDeEntrada({ children }: { children: ReactNode }) {
  const endereco = new URL(urlPublica()).host;
  const t = (await textosDe(textosDoLogin)).arte;
  return (
    <div className="auth">
      <aside className="auth__art" aria-hidden="true">
        <div className="auth__brand">
          <Marca />
          <span className="brand-name">
            <strong>Marreira Router</strong>
            <span>{t.lema}</span>
          </span>
        </div>
        <svg className="auth__tracks" viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice">
          <g fill="none" strokeLinecap="round">
            <path id="t1" d="M-20 210 H140 C220 210 240 90 330 90 H640" className="trk trk--live" />
            <path id="t2" d="M140 210 C220 210 240 210 330 210 H640" className="trk trk--live" />
            <path id="t3" d="M140 210 C220 210 240 330 330 330 H640" className="trk" />
            <path d="M330 90 C400 90 420 40 480 40 H640" className="trk" />
            <path id="t4" d="M330 210 C400 210 420 160 480 160 H640" className="trk trk--live" />
            <path d="M330 330 C400 330 420 380 480 380 H640" className="trk trk--hold" />
          </g>
          <circle cx="140" cy="210" r="9" className="stn" />
          <circle cx="330" cy="90" r="7" className="stn stn--sm" />
          <circle cx="330" cy="210" r="7" className="stn stn--sm" />
          <circle cx="330" cy="330" r="7" className="stn stn--sm stn--off" />
          <g className="pkts">
            <circle r="4">
              <animateMotion dur="3.2s" repeatCount="indefinite">
                <mpath href="#t1" />
              </animateMotion>
            </circle>
            <circle r="4">
              <animateMotion dur="2.6s" begin="-1.1s" repeatCount="indefinite">
                <mpath href="#t2" />
              </animateMotion>
            </circle>
            <circle r="4">
              <animateMotion dur="3.8s" begin="-2s" repeatCount="indefinite">
                <mpath href="#t4" />
              </animateMotion>
            </circle>
          </g>
        </svg>
        <div className="auth__copy">
          <h1>{t.titulo}</h1>
          <ul>
            <li>
              <span className="lamp lamp--go" />
              {t.contas}
            </li>
            <li>
              <span className="lamp lamp--lamp" />
              {t.chaves}
            </li>
            <li>
              <span className="lamp lamp--hold" />
              {t.rastro}
            </li>
          </ul>
        </div>
      </aside>

      <main className="auth__main">
        <div className="auth__panel">{children}</div>
        <div className="auth__idioma">
          <TrocaDeIdioma />
        </div>
        <p className="auth__foot">
          {t.instanciaEm} <code>{endereco}</code>
        </p>
      </main>
    </div>
  );
}
