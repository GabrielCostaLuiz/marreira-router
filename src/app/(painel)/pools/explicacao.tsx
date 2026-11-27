// "Pool × combo": o aviso fixo do topo de Pools (a página e o esqueleto dela mostram o mesmo).
import { Icone } from '@/components/icone';

export function ExplicacaoDoPool() {
  return (
    <div className="callout callout--lamp">
      <Icone nome="layers" />
      <div className="callout__body">
        <strong>Pool × combo</strong>
        <span>O pool responde “quais contas”. O combo responde “qual modelo, em que ordem, e quando desistir”. Um estágio de combo pode mirar um pool inteiro, contas escolhidas ou um provedor.</span>
      </div>
    </div>
  );
}
