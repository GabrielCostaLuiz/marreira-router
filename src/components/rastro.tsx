'use client';
// Rastro da decisão do roteador (o `MR.h.trace` do protótipo): um passo por linha, com o estado no marcador. Usado no
// detalhe da requisição e no Simulador.
import type { PassoDoRastro } from '@/engine/tipos';
import { useFormato, useTextos } from '@/i18n/cliente';
import { textosDasPecas } from '@/i18n/pecas';
import { Icone } from './icone';

export function Rastro({ passos }: { passos: PassoDoRastro[] }) {
  const t = useTextos(textosDasPecas);
  const { ms } = useFormato();
  if (!passos.length) return <p className="t-sm t-faint">{t.semRastro}</p>;
  return (
    <ol className="trace">
      {passos.map((p, i) => (
        <li key={i} className={`trace__step trace__step--${p.estado}`}>
          <span className="trace__dot" aria-hidden="true">
            {p.estado === 'fail' ? <Icone nome="x" /> : p.estado === 'ok' ? <Icone nome="check" /> : null}
          </span>
          <div className="trace__body">
            <div className="trace__title">
              <strong>{p.titulo}</strong>
              {p.ms ? <span className="trace__ms">{ms(p.ms)}</span> : null}
            </div>
            <p className="trace__detail">{p.detalhe}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
