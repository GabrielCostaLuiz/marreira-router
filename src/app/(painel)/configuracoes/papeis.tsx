// Os cinco papéis, fixos, embaixo da Equipe (a página e o esqueleto dela mostram o mesmo).
import { PAPEIS } from '@/server/auth/papeis';

export function PapeisDaEquipe() {
  return (
    <div className="grid-2">
      {Object.values(PAPEIS).map((p) => (
        <div key={p.rotulo} className="kind-card">
          <span className="t-label">{p.rotulo}</span>
          <p>{p.descricao}</p>
        </div>
      ))}
    </div>
  );
}
