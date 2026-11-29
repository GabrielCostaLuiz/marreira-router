// Os cinco papéis, fixos, embaixo da Equipe (a página e o esqueleto dela mostram o mesmo). Nome e descrição vêm do
// dicionário dos papéis, no idioma de quem olha.
import { textosDosPapeis } from '@/i18n/papeis';
import { textosDe } from '@/i18n/servidor';

export async function PapeisDaEquipe() {
  const papeis = await textosDe(textosDosPapeis);
  return (
    <div className="grid-2">
      {Object.values(papeis).map((p) => (
        <div key={p.rotulo} className="kind-card">
          <span className="t-label">{p.rotulo}</span>
          <p>{p.descricao}</p>
        </div>
      ))}
    </div>
  );
}
