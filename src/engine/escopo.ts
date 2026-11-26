// Alcance de uma chave: as contas que ela pode usar, por provedor (todas, escolhidas, por etiqueta) e por pools
// inteiros. Módulo pequeno e puro de propósito: o planejador usa, e a tela de chave usa no NAVEGADOR para o resumo
// "Alcance desta chave" atualizar enquanto se marca, sem levar o planejador inteiro para o bundle.
import type { EscopoDaChave } from './esquemas';

export type ContaDoEscopo = { id: string; provedorId: string; tags: readonly string[] };
export type PoolDoEscopo = { id: string; membros: readonly string[] };

export function alcanceDoEscopo(escopo: EscopoDaChave, contas: readonly ContaDoEscopo[], pools: readonly PoolDoEscopo[]): Set<string> {
  const saida = new Set<string>();
  for (const [provedorId, noProvedor] of Object.entries(escopo.providers)) {
    const doProvedor = contas.filter((c) => c.provedorId === provedorId);
    if (noProvedor.mode === 'all') doProvedor.forEach((c) => saida.add(c.id));
    else if (noProvedor.mode === 'selected') noProvedor.accounts.forEach((id) => saida.add(id));
    else doProvedor.filter((c) => c.tags.includes(noProvedor.tag)).forEach((c) => saida.add(c.id));
  }
  for (const poolId of escopo.pools) pools.find((p) => p.id === poolId)?.membros.forEach((id) => saida.add(id));
  return saida;
}
