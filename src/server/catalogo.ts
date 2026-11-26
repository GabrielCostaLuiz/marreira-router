// Catálogo de modelos (tabela `Model`): preço de referência por milhão, contexto e capacidades de cada modelo. É dele
// que saem o custo e o equivalente de cada requisição, a checagem de contexto estourado e a de imagem. Completar =
// criar a linha dos modelos que os provedores conectados servem e que ainda não estão lá, com a referência do motor do
// 9router. Nunca sobrescreve: preço editado no painel fica. Modelo sem preço conhecido não entra (custo "sem preço" é
// honesto; zero inventado não é) e volta na lista `semPreco`.
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { familiaDoModelo, referenciaDoModelo } from '@/upstream/catalogo';

const log = logDaArea('catalogo');

export async function completarCatalogo(): Promise<{ criados: string[]; semPreco: string[] }> {
  const [provedores, existentes] = await Promise.all([db().provider.findMany({ select: { id: true, upstreamId: true, models: true } }), db().model.findMany({ select: { id: true } })]);
  const ja = new Set(existentes.map((m) => m.id));
  const novos = new Map<string, NonNullable<ReturnType<typeof referenciaDoModelo>>>();
  const semPreco = new Set<string>();
  for (const p of provedores) {
    for (const modelo of p.models) {
      if (modelo === '*' || ja.has(modelo) || novos.has(modelo)) continue;
      const ref = referenciaDoModelo(p.id, modelo) ?? referenciaDoModelo(p.upstreamId, modelo);
      if (ref) {
        novos.set(modelo, ref);
        semPreco.delete(modelo);
      } else semPreco.add(modelo);
    }
  }
  if (novos.size) {
    await db().model.createMany({
      data: [...novos].map(([id, r]) => ({ id, name: id, family: familiaDoModelo(id), contextTokens: r.contexto, priceInPerM: r.precoEntrada, priceOutPerM: r.precoSaida, capabilities: r.capacidades })),
      skipDuplicates: true,
    });
    invalidarFoto();
    log.info({ criados: novos.size, semPreco: semPreco.size }, 'catálogo de modelos completado');
  }
  return { criados: [...novos.keys()].sort(), semPreco: [...semPreco].sort() };
}

/** Para quem acabou de mudar provedores: completa sem derrubar a operação se algo falhar (vai ao log). */
export async function completarCatalogoSemFalhar(): Promise<void> {
  try {
    await completarCatalogo();
  } catch (erro) {
    log.error({ erro: (erro as Error).message }, 'não foi possível completar o catálogo de modelos');
  }
}
