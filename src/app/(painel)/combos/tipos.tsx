// Os três tipos de combo, fixos, no topo de Combos (a página e o esqueleto dela mostram o mesmo).
import { textosDosCombos } from '@/i18n/combos';
import { textosDe } from '@/i18n/servidor';
import type { TipoDoCombo } from '@/server/painel/combos';

const TIPOS: TipoDoCombo[] = ['models', 'accounts', 'hybrid'];

export async function TiposDeCombo() {
  const t = await textosDe(textosDosCombos);
  return (
    <div className="grid-3 kind-cards">
      {TIPOS.map((tipo) => (
        <div key={tipo} className="kind-card">
          <span className="t-label">{t.tipos[tipo].rotulo}</span>
          <p>{t.tipos[tipo].descricao}</p>
        </div>
      ))}
    </div>
  );
}
