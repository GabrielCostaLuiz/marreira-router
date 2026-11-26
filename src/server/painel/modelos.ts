// Modelos no painel: o catálogo (preço de referência, contexto, capacidades e quem serve cada modelo) e os modelos
// virtuais (um nome estável, `mr/opus`, que resolve para alvos em ordem). Renomear um virtual propaga para as chaves
// (lista e modelo fixo) e para as regras que trocam o pedido por ele; excluir é recusado quando ele é o modelo fixo de
// uma chave ou o destino de uma regra (nada fica apontando para um nome que não existe).
import { z } from 'zod';
import { esquemaAlvosDoModeloVirtual, esquemaModelosDaChave, type AlvoDoModeloVirtual } from '@/engine/esquemas';
import { esquemaAcao } from '@/engine/regras';
import { auditar } from '@/server/auditoria';
import { completarCatalogo } from '@/server/catalogo';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { Recusa, type Ator } from './acao';

export const CAPACIDADES = { tools: 'Ferramentas', vision: 'Visão', reasoning: 'Raciocínio' } as const;
type Capacidade = keyof typeof CAPACIDADES;

function mudou(): void {
  invalidarFoto();
  esquecerChaves();
}

// ─── Catálogo ───────────────────────────────────────────────────────────────────────────────────────────────────

export const esquemaDoModeloDoCatalogo = z.object({
  nome: z.string().trim().min(1, 'Dê um nome ao modelo.').max(80),
  contexto: z.number().int().min(1_000, 'o mínimo é 1.000 tokens').max(10_000_000),
  precoEntrada: z.number().min(0).max(10_000),
  precoSaida: z.number().min(0).max(10_000),
  capacidades: z.array(z.enum(Object.keys(CAPACIDADES) as [Capacidade, ...Capacidade[]])).default([]),
});
export type ModeloDoCatalogo = z.infer<typeof esquemaDoModeloDoCatalogo>;

export async function editarModeloDoCatalogo(id: string, dados: ModeloDoCatalogo, ator: Ator): Promise<void> {
  const antes = await db().model.findUnique({ where: { id } });
  if (!antes) throw new Recusa('Este modelo não está mais no catálogo.', 'Modelo não encontrado');
  await db().model.update({ where: { id }, data: { name: dados.nome, contextTokens: dados.contexto, priceInPerM: dados.precoEntrada, priceOutPerM: dados.precoSaida, capabilities: dados.capacidades } });
  invalidarFoto();
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'modelo.editado',
    alvo: id,
    ip: ator.ip,
    antes: { nome: antes.name, contexto: antes.contextTokens, precoEntrada: Number(antes.priceInPerM), precoSaida: Number(antes.priceOutPerM), capacidades: antes.capabilities },
    depois: dados,
  });
}

export async function completarCatalogoPeloPainel(ator: Ator) {
  const r = await completarCatalogo();
  if (r.criados.length) await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'catalogo.completado', alvo: 'catalogo', detalhe: `${r.criados.length} modelo(s): ${r.criados.join(', ')}`, ip: ator.ip });
  return r;
}

const ATENDENDO = new Set(['ok', 'warn']);

export async function listarCatalogo(agora = Date.now()) {
  const [modelos, provedores, { foto }] = await Promise.all([
    db().model.findMany({ orderBy: [{ family: 'asc' }, { id: 'asc' }] }),
    db().provider.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, models: true, accounts: { select: { id: true } } } }),
    obterFoto(),
  ]);
  const vivo = estadoVivo().sobrepor(foto, agora);
  const status = new Map(vivo.contas.map((c) => [c.id, c.status]));
  const servidoPor = (modelo: string) =>
    provedores
      .filter((p) => p.models.includes(modelo))
      .map((p) => ({ id: p.id, nome: p.name, total: p.accounts.length, atendendo: p.accounts.filter((a) => ATENDENDO.has(status.get(a.id) ?? 'ok')).length }));
  const noCatalogo = new Set(modelos.map((m) => m.id));
  const semPreco = [...new Set(provedores.flatMap((p) => p.models))].filter((m) => m !== '*' && !noCatalogo.has(m)).sort();
  return {
    modelos: modelos.map((m) => ({
      id: m.id,
      nome: m.name,
      familia: m.family,
      contexto: m.contextTokens,
      precoEntrada: Number(m.priceInPerM),
      precoSaida: Number(m.priceOutPerM),
      capacidades: m.capabilities,
      servidoPor: servidoPor(m.id),
    })),
    semPreco: semPreco.map((id) => ({ id, servidoPor: servidoPor(id) })),
  };
}

export type ModeloDaLista = Awaited<ReturnType<typeof listarCatalogo>>['modelos'][number];

// ─── Modelos virtuais ───────────────────────────────────────────────────────────────────────────────────────────

export const esquemaDoModeloVirtual = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^mr\/[a-z0-9][a-z0-9.-]{1,30}$/, 'comece com mr/ e use letras minúsculas, números, ponto ou hífen'),
    descricao: z.string().trim().max(200).default(''),
    /** Modelo entregue nos alvos que não são combo (o combo já define o modelo de cada estágio). */
    modelo: z.string().trim().max(120).nullable().default(null),
    alvos: esquemaAlvosDoModeloVirtual.max(8, 'no máximo 8 alvos'),
  })
  .refine((d) => d.modelo || d.alvos.every((a) => a.type === 'combo'), { message: 'Escolha o modelo entregue: só alvo combo dispensa.', path: ['modelo'] });
export type FormularioDoModeloVirtual = z.infer<typeof esquemaDoModeloVirtual>;

async function conferirAlvos(alvos: AlvoDoModeloVirtual[]): Promise<void> {
  const [combos, pools, provedores, contas] = await Promise.all([
    db().combo.findMany({ select: { id: true } }),
    db().pool.findMany({ select: { id: true } }),
    db().provider.findMany({ select: { id: true } }),
    db().account.findMany({ select: { id: true } }),
  ]);
  const existe = { combo: new Set(combos.map((c) => c.id)), pool: new Set(pools.map((p) => p.id)), provider: new Set(provedores.map((p) => p.id)), accounts: new Set(contas.map((c) => c.id)) };
  for (const a of alvos) {
    const ok = a.type === 'accounts' ? a.ids.every((id) => existe.accounts.has(id)) : existe[a.type].has(a.id);
    if (!ok) throw new Recusa('Um dos alvos não existe mais (combo, pool, provedor ou conta). Recarregue a página e escolha de novo.', 'Alvo não encontrado');
  }
}

/** Quem cita o virtual pelo nome: chaves (na lista de modelos ou como modelo fixo) e regras que trocam o pedido por ele. */
async function referencias(id: string) {
  const [chaves, regras] = await Promise.all([db().apiKey.findMany({ where: { status: 'active' } }), db().rule.findMany()]);
  return {
    chaves: chaves.flatMap((k) => {
      const m = esquemaModelosDaChave.safeParse(k.models);
      return m.success && (m.data.list.includes(id) || m.data.forced === id) ? [{ id: k.id, nome: k.name, modelos: m.data }] : [];
    }),
    regras: regras.flatMap((r) => {
      const a = esquemaAcao.safeParse(r.action);
      return a.success && a.data.tipo === 'route' && a.data.para === id ? [{ id: r.id, nome: r.name, acao: a.data }] : [];
    }),
  };
}

async function nomeLivre(id: string, atual: string | null): Promise<void> {
  if (id === atual) return;
  const [virtual, combo] = await Promise.all([db().virtualModel.findUnique({ where: { id } }), db().combo.findUnique({ where: { id } })]);
  if (virtual) throw new Recusa(`Já existe um modelo virtual ${id}.`, 'Nome em uso');
  if (combo) throw new Recusa(`${id} já é o nome de um combo.`, 'Nome em uso');
}

const resumo = (d: FormularioDoModeloVirtual) => ({ id: d.id, modelo: d.modelo, alvos: d.alvos });

export async function criarModeloVirtual(dados: FormularioDoModeloVirtual, ator: Ator): Promise<{ id: string }> {
  await nomeLivre(dados.id, null);
  await conferirAlvos(dados.alvos);
  await db().virtualModel.create({ data: { id: dados.id, description: dados.descricao, model: dados.modelo, targets: dados.alvos } });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'modelo-virtual.criado', alvo: dados.id, ip: ator.ip, depois: resumo(dados) });
  return { id: dados.id };
}

export async function editarModeloVirtual(idAtual: string, dados: FormularioDoModeloVirtual, ator: Ator): Promise<{ id: string; chaves: number; regras: number }> {
  const antes = await db().virtualModel.findUnique({ where: { id: idAtual } });
  if (!antes) throw new Recusa('Este modelo virtual não existe mais.', 'Modelo virtual não encontrado');
  await nomeLivre(dados.id, idAtual);
  await conferirAlvos(dados.alvos);
  const renomeou = dados.id !== idAtual;
  const refs = renomeou ? await referencias(idAtual) : { chaves: [], regras: [] };
  const trocar = (x: string) => (x === idAtual ? dados.id : x);
  await db().$transaction([
    db().virtualModel.update({ where: { id: idAtual }, data: { id: dados.id, description: dados.descricao, model: dados.modelo, targets: dados.alvos } }),
    ...refs.chaves.map((k) => db().apiKey.update({ where: { id: k.id }, data: { models: { ...k.modelos, list: k.modelos.list.map(trocar), forced: k.modelos.forced === idAtual ? dados.id : k.modelos.forced } } })),
    ...refs.regras.map((r) => db().rule.update({ where: { id: r.id }, data: { action: { ...r.acao, para: dados.id } } })),
  ]);
  mudou();
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'modelo-virtual.editado',
    alvo: dados.id,
    detalhe: renomeou ? `renomeado de ${idAtual}; ${refs.chaves.length} chave(s) e ${refs.regras.length} regra(s) atualizadas` : undefined,
    ip: ator.ip,
    antes: { id: antes.id, modelo: antes.model, alvos: antes.targets },
    depois: resumo(dados),
  });
  return { id: dados.id, chaves: refs.chaves.length, regras: refs.regras.length };
}

export async function excluirModeloVirtual(id: string, ator: Ator): Promise<{ chaves: number }> {
  const virtual = await db().virtualModel.findUnique({ where: { id } });
  if (!virtual) throw new Recusa('Este modelo virtual não existe mais.', 'Modelo virtual não encontrado');
  const refs = await referencias(id);
  const bloqueios = [...refs.chaves.filter((k) => k.modelos.forced === id).map((k) => `modelo fixo da chave "${k.nome}"`), ...refs.regras.map((r) => `regra "${r.nome}"`)];
  if (bloqueios.length) throw new Recusa(`O modelo virtual é ${bloqueios.join('; ')}. Troque isso antes de excluir.`, 'O modelo virtual ainda é usado');
  await db().$transaction([
    // Sair da lista de modelos liberados só estreita o que a chave pode chamar: nunca alarga.
    ...refs.chaves.map((k) => db().apiKey.update({ where: { id: k.id }, data: { models: { ...k.modelos, list: k.modelos.list.filter((x) => x !== id) } } })),
    db().virtualModel.delete({ where: { id } }),
  ]);
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'modelo-virtual.excluido', alvo: id, detalhe: `saiu de ${refs.chaves.length} chave(s)`, ip: ator.ip, antes: { modelo: virtual.model, alvos: virtual.targets } });
  return { chaves: refs.chaves.length };
}

/** Modelos virtuais com o rótulo de cada alvo, e o que o editor oferece (combos, pools, provedores, contas, modelos). */
export async function dadosDosModelosVirtuais() {
  const [virtuais, combos, pools, provedores, contas, modelos] = await Promise.all([
    db().virtualModel.findMany({ orderBy: { id: 'asc' } }),
    db().combo.findMany({ orderBy: { id: 'asc' }, select: { id: true, active: true } }),
    db().pool.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    db().provider.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, models: true } }),
    db().account.findMany({ orderBy: [{ providerId: 'asc' }, { priority: 'asc' }], select: { id: true, providerId: true, alias: true } }),
    db().model.findMany({ orderBy: { id: 'asc' }, select: { id: true } }),
  ]);
  const ref = new Map(contas.map((c) => [c.id, `${c.providerId}@${c.alias}`]));
  const rotulo = (a: AlvoDoModeloVirtual): string => {
    if (a.type === 'combo') return a.id;
    if (a.type === 'pool') return pools.find((p) => p.id === a.id)?.name ?? 'pool removido';
    if (a.type === 'provider') return `${provedores.find((p) => p.id === a.id)?.name ?? a.id} (todas as contas)`;
    return a.ids.map((id) => ref.get(id) ?? 'conta removida').join(', ');
  };
  return {
    virtuais: virtuais.map((v) => {
      const alvos = esquemaAlvosDoModeloVirtual.safeParse(v.targets);
      const lista = alvos.success ? alvos.data : [];
      return { id: v.id, descricao: v.description, modelo: v.model, alvos: lista.map((a) => ({ alvo: a, rotulo: rotulo(a) })) };
    }),
    opcoes: {
      combos: combos.map((c) => ({ id: c.id, ativo: c.active })),
      pools: pools.map((p) => ({ id: p.id, nome: p.name })),
      provedores: provedores.map((p) => ({ id: p.id, nome: p.name })),
      contas: contas.map((c) => ({ id: c.id, ref: ref.get(c.id)! })),
      modelos: [...new Set([...modelos.map((m) => m.id), ...provedores.flatMap((p) => p.models.filter((m) => m !== '*'))])].sort(),
    },
  };
}

export type DadosDosModelosVirtuais = Awaited<ReturnType<typeof dadosDosModelosVirtuais>>;
