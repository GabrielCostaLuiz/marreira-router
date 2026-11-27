// Os três tipos de combo, fixos, no topo de Combos (a página e o esqueleto dela mostram o mesmo).
import { TIPOS_DE_COMBO } from './rotulos';

export function TiposDeCombo() {
  return (
    <div className="grid-3 kind-cards">
      {Object.values(TIPOS_DE_COMBO).map((t) => (
        <div key={t.rotulo} className="kind-card">
          <span className="t-label">{t.rotulo}</span>
          <p>{t.descricao}</p>
        </div>
      ))}
    </div>
  );
}
