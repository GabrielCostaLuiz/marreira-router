// Dados do mapa "Por onde o tráfego está indo" (Visão geral): chaves → combos ou modelo direto → contas. Os trilhos
// possíveis vêm da configuração (o que cada chave pode pedir, as contas de cada estágio do combo); os acesos, das
// requisições das últimas 24 h. O desenho (geometria) é de `src/lib/mapa-de-rotas.ts`.
import { esquemaModelosDaChave } from '@/engine/esquemas';
import { pressao } from '@/engine/estrategias';
import { contasDoAlvo } from '@/engine/planejar';
import { DIRETO, type DadosDoMapa } from '@/lib/mapa-de-rotas';
import { seloDoProvedor } from '@/lib/selos';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { obterFoto } from '@/server/foto';

export async function dadosDoMapa(agora: number): Promise<DadosDoMapa> {
  const servidor = await obterFoto();
  const foto = estadoVivo().sobrepor(servidor.foto, agora);
  const [chaves, trafego] = await Promise.all([
    db().apiKey.findMany({ where: { status: 'active' }, select: { id: true, name: true, models: true }, orderBy: { createdAt: 'asc' } }),
    db().$queryRaw<Array<{ keyId: string | null; comboId: string | null; servedAccountId: string | null; n: number }>>`
      SELECT "keyId", "comboId", "servedAccountId", count(*)::int AS n FROM "RequestLog"
      WHERE at >= ${new Date(agora - 86_400_000)} GROUP BY 1, 2, 3`,
  ]);

  const combos = foto.combos.filter((c) => c.ativo);
  const idsDosCombos = new Set(combos.map((c) => c.id));
  const fluxo = new Map<string, number>();
  const somar = (de: string, para: string, n: number) => fluxo.set(`${de}>${para}`, (fluxo.get(`${de}>${para}`) ?? 0) + n);
  const pedidosDa = new Map<string, number>();
  for (const t of trafego) {
    const meio = t.comboId && idsDosCombos.has(t.comboId) ? t.comboId : DIRETO;
    if (t.keyId) {
      somar(t.keyId, meio, t.n);
      pedidosDa.set(t.keyId, (pedidosDa.get(t.keyId) ?? 0) + t.n);
    }
    if (t.servedAccountId) somar(meio, t.servedAccountId, t.n);
    pedidosDa.set(meio, (pedidosDa.get(meio) ?? 0) + t.n);
  }

  const arestas = new Map<string, { de: string; para: string; n: number }>();
  const ligar = (de: string, para: string) => arestas.set(`${de}>${para}`, { de, para, n: fluxo.get(`${de}>${para}`) ?? 0 });
  for (const k of chaves) {
    const m = esquemaModelosDaChave.safeParse(k.models);
    const modelos = m.success ? m.data : esquemaModelosDaChave.parse({});
    if (modelos.forced) ligar(k.id, idsDosCombos.has(modelos.forced) ? modelos.forced : DIRETO);
    else if (modelos.mode === 'all') {
      for (const c of combos) ligar(k.id, c.id);
      ligar(k.id, DIRETO);
    } else {
      for (const c of modelos.combos) if (idsDosCombos.has(c)) ligar(k.id, c);
      if (modelos.list.length) ligar(k.id, DIRETO);
    }
  }
  const idsDasContas = new Set(foto.contas.map((c) => c.id));
  for (const c of combos) for (const e of c.estagios) for (const id of contasDoAlvo(e.alvo, foto)) if (idsDasContas.has(id)) ligar(c.id, id);
  // O que andou de verdade entra mesmo fora da configuração atual (combo editado, chave que mudou de escopo).
  for (const [k] of fluxo) {
    const [de, para] = k.split('>') as [string, string];
    const valido = (id: string) => id === DIRETO || idsDosCombos.has(id) || idsDasContas.has(id) || chaves.some((x) => x.id === id);
    if (valido(de) && valido(para)) ligar(de, para);
  }

  const ordem = new Map(foto.provedores.map((p, i) => [p.id, i]));
  const contas = [...foto.contas]
    .sort((a, b) => (ordem.get(a.provedorId) ?? 99) - (ordem.get(b.provedorId) ?? 99) || a.prioridade - b.prioridade || a.alias.localeCompare(b.alias))
    .map((c) => {
      const p = foto.provedores.find((x) => x.id === c.provedorId);
      return {
        id: c.id,
        ref: `${c.provedorId}@${c.alias}`,
        provedorId: c.provedorId,
        sigla: seloDoProvedor({ id: c.provedorId, nome: p?.nome ?? c.provedorId }).sigla,
        status: c.status,
        cotaPct: c.cotas.length ? pressao(c) : null,
      };
    });
  return {
    chaves: chaves.map((k) => ({ id: k.id, nome: k.name, pedidos: pedidosDa.get(k.id) ?? 0 })),
    combos: combos.map((c) => ({ id: c.id, estagios: c.estagios.length, pedidos: pedidosDa.get(c.id) ?? 0 })),
    contas,
    arestas: [...arestas.values()],
  };
}
