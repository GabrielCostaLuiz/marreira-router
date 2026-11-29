// "Pool × combo": o aviso fixo do topo de Pools (a página e o esqueleto dela mostram o mesmo).
import { Icone } from '@/components/icone';
import { textosDosPools } from '@/i18n/pools';
import { textosDe } from '@/i18n/servidor';

export async function ExplicacaoDoPool() {
  const t = await textosDe(textosDosPools);
  return (
    <div className="callout callout--lamp">
      <Icone nome="layers" />
      <div className="callout__body">
        <strong>{t.explicacao.titulo}</strong>
        <span>{t.explicacao.texto}</span>
      </div>
    </div>
  );
}
