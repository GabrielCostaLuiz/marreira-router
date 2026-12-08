// O esqueleto das leituras de um período, com os MESMOS rótulos da peça de verdade (`LeiturasDoPeriodo`): ao trocar o período
// o texto não pula, só os números viram osso. As faíscas aparecem onde a leitura de verdade tem uma.
import { textosDasEstatisticas } from '@/i18n/estatisticas';
import { textosDe } from '@/i18n/servidor';
import type { Periodo } from '@/lib/periodos';
import type { QualLeitura } from './estatisticas';
import { EsqueletoDeLeituras, type LeituraEsqueleto } from './esqueleto';

export async function EsqueletoDasLeiturasDoPeriodo({ quais, periodo }: { quais: QualLeitura[]; periodo: Periodo }) {
  const t = await textosDe(textosDasEstatisticas);
  const rotulo = t.periodos[periodo].rotulo;
  const leituras: Record<QualLeitura, LeituraEsqueleto> = {
    pedidos: { rotulo: `${t.leituras.requisicoes} · ${rotulo}`, icone: 'activity', spark: true },
    sucesso: { rotulo: t.leituras.sucesso, icone: 'check', spark: true },
    falha: { rotulo: t.leituras.taxaDeFalha, icone: 'alert' },
    p95: { rotulo: t.leituras.latencia, icone: 'clock', spark: true },
    tokens: { rotulo: `${t.leituras.tokens} · ${rotulo}`, icone: 'zap', spark: true },
    custo: { rotulo: `${t.leituras.custo} · ${rotulo}`, icone: 'dollar', spark: true },
  };
  return <EsqueletoDeLeituras leituras={quais.map((q) => leituras[q])} />;
}
