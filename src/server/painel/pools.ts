// Pools de contas no painel: um nome só para um grupo de contas de um ou vários provedores, usado como alvo de estágio
// de combo, de modelo virtual e no escopo de chave. Quem entra ou sai do pool muda em um lugar. Excluir é recusado
// enquanto algo aponta para o pool: nenhuma rota fica mirando o vazio.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { esquemaAlvo, esquemaAlvosDoModeloVirtual, esquemaEscopoDaChave, esquemaEstrategia } from '@/engine/esquemas';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { estrategiaDoBanco, estrategiaParaOBanco, invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { Recusa, type Ator } from './acao';

export const esquemaDoPool = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao pool.').max(60),
  descricao: z.string().trim().max(200).default(''),
  estrategia: esquemaEstrategia,
  sticky: z.boolean(),
  membros: z.array(z.string().trim().min(1)).min(1, 'Escolha pelo menos uma conta.').max(200),
});
export type FormularioDoPool = z.infer<typeof esquemaDoPool>;

function mudou(): void {
  invalidarFoto();
  esquecerChaves();
}

async function conferirMembros(membros: string[]): Promise<string[]> {
  const unicos = [...new Set(membros)];
  const existem = await db().account.count({ where: { id: { in: unicos } } });
  if (existem !== unicos.length) throw new Recusa('Uma das contas escolhidas não existe mais. Recarregue a página e escolha de novo.', 'Conta não encontrada');
  return unicos;
}

const resumo = (d: FormularioDoPool) => ({ nome: d.nome, estrategia: d.estrategia, sticky: d.sticky, membros: d.membros });

export async function criarPool(dados: FormularioDoPool, ator: Ator): Promise<{ id: string }> {
  const membros = await conferirMembros(dados.membros);
  const id = randomUUID();
  await db().pool.create({
    data: {
      id,
      name: dados.nome,
      description: dados.descricao,
      strategy: estrategiaParaOBanco(dados.estrategia),
      sticky: dados.sticky,
      members: { create: membros.map((accountId, position) => ({ accountId, position })) },
    },
  });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'pool.criado', alvo: id, detalhe: `${dados.nome}: ${membros.length} conta(s)`, ip: ator.ip, depois: resumo({ ...dados, membros }) });
  return { id };
}

export async function editarPool(id: string, dados: FormularioDoPool, ator: Ator): Promise<{ id: string }> {
  const antes = await db().pool.findUnique({ where: { id }, include: { members: { orderBy: { position: 'asc' } } } });
  if (!antes) throw new Recusa('Este pool não existe mais.', 'Pool não encontrado');
  const membros = await conferirMembros(dados.membros);
  await db().$transaction([
    db().poolMember.deleteMany({ where: { poolId: id } }),
    db().pool.update({
      where: { id },
      data: {
        name: dados.nome,
        description: dados.descricao,
        strategy: estrategiaParaOBanco(dados.estrategia),
        sticky: dados.sticky,
        members: { create: membros.map((accountId, position) => ({ accountId, position })) },
      },
    }),
  ]);
  mudou();
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'pool.editado',
    alvo: id,
    detalhe: dados.nome,
    ip: ator.ip,
    antes: { nome: antes.name, estrategia: estrategiaDoBanco(antes.strategy), sticky: antes.sticky, membros: antes.members.map((m) => m.accountId) },
    depois: resumo({ ...dados, membros }),
  });
  return { id };
}

/** Quem aponta para o pool: estágios de combo, modelos virtuais e chaves (no escopo). */
async function referencias(id: string) {
  const [estagios, virtuais, chaves] = await Promise.all([db().comboStage.findMany({ select: { comboId: true, position: true, target: true } }), db().virtualModel.findMany(), db().apiKey.findMany({ where: { status: 'active' } })]);
  return {
    combos: [
      ...new Set(
        estagios.flatMap((e) => {
          const alvo = esquemaAlvo.safeParse(e.target);
          return alvo.success && alvo.data.type === 'pool' && alvo.data.id === id ? [e.comboId] : [];
        }),
      ),
    ],
    virtuais: virtuais.flatMap((v) => {
      const alvos = esquemaAlvosDoModeloVirtual.safeParse(v.targets);
      return alvos.success && alvos.data.some((a) => a.type === 'pool' && a.id === id) ? [v.id] : [];
    }),
    chaves: chaves.flatMap((k) => {
      const escopo = esquemaEscopoDaChave.safeParse(k.scope);
      return escopo.success && escopo.data.pools.includes(id) ? [k.name] : [];
    }),
  };
}

export async function excluirPool(id: string, ator: Ator): Promise<void> {
  const pool = await db().pool.findUnique({ where: { id }, include: { members: true } });
  if (!pool) throw new Recusa('Este pool não existe mais.', 'Pool não encontrado');
  const r = await referencias(id);
  const usos = [...r.combos.map((c) => `combo ${c}`), ...r.virtuais.map((v) => `modelo virtual ${v}`), ...r.chaves.map((k) => `chave "${k}"`)];
  if (usos.length) throw new Recusa(`O pool é usado por: ${usos.join('; ')}. Tire o pool de lá antes de excluir.`, 'Este pool está em uso');
  await db().pool.delete({ where: { id } });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'pool.excluido', alvo: id, detalhe: pool.name, ip: ator.ip, antes: { nome: pool.name, membros: pool.members.map((m) => m.accountId) } });
}

// ─── Leitura para as telas ──────────────────────────────────────────────────────────────────────────────────────

const ATENDENDO = new Set(['ok', 'warn']);

export async function listarPools(agora = Date.now()) {
  const [pools, contas, vivo] = await Promise.all([
    db().pool.findMany({ orderBy: { name: 'asc' }, include: { members: { orderBy: { position: 'asc' } } } }),
    db().account.findMany({ orderBy: [{ providerId: 'asc' }, { priority: 'asc' }], select: { id: true, providerId: true, alias: true, plan: true, provider: { select: { name: true } } } }),
    obterFoto().then((f) => estadoVivo().sobrepor(f.foto, agora)),
  ]);
  const viva = new Map(vivo.contas.map((c) => [c.id, c]));
  const porId = new Map(contas.map((c) => [c.id, c]));
  const lista = await Promise.all(
    pools.map(async (p) => {
      const membros = p.members.flatMap((m) => {
        const c = porId.get(m.accountId);
        if (!c) return [];
        const v = viva.get(c.id);
        const maior = v?.cotas.reduce((x, q) => Math.max(x, q.usadoPct), 0) ?? 0;
        return [{ id: c.id, ref: `${c.providerId}@${c.alias}`, provedorId: c.providerId, plano: c.plan, status: v?.status ?? 'ok', cotaPct: v?.cotas.length ? maior : null }];
      });
      return {
        id: p.id,
        nome: p.name,
        descricao: p.description,
        estrategia: estrategiaDoBanco(p.strategy),
        sticky: p.sticky,
        membros,
        atendendo: membros.filter((m) => ATENDENDO.has(m.status)).length,
        provedores: new Set(membros.map((m) => m.provedorId)).size,
        usadoPor: await referencias(p.id),
      };
    }),
  );
  return {
    pools: lista,
    contas: contas.map((c) => ({ id: c.id, alias: c.alias, provedorId: c.providerId, provedorNome: c.provider.name, plano: c.plan, status: viva.get(c.id)?.status ?? 'ok' })),
  };
}

export type PoolDaLista = Awaited<ReturnType<typeof listarPools>>['pools'][number];
export type ContaParaPool = Awaited<ReturnType<typeof listarPools>>['contas'][number];
