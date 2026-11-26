// Combos no painel: um nome que o cliente chama como modelo, com uma linha de estágios por trás. Aqui ficam a lista, o
// construtor e as operações (criar, editar, renomear, ligar/desligar, duplicar, excluir). Renomear e excluir mexem no
// que cita o combo pelo nome (chaves, modelos virtuais, regras): nada fica apontando para um combo que não existe.
import { z } from 'zod';
import {
  esquemaAlvo,
  esquemaAlvosDoModeloVirtual,
  esquemaEstrategia,
  esquemaModelosDaChave,
  esquemaPortaoDeAvanco,
  type Alvo,
} from '@/engine/esquemas';
import { esquemaAcao } from '@/engine/regras';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { estrategiaDoBanco, estrategiaParaOBanco, invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { Recusa, type Ator } from './acao';

const DIA = 86_400_000;
const MAX_ESTAGIOS = 8;

// ─── Formulário ─────────────────────────────────────────────────────────────────────────────────────────────────

export const esquemaNomeDoCombo = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,39}$/, 'nome: 2 a 40 caracteres, letras minúsculas, números e hífen');

export const esquemaEstagioDoCombo = z.object({
  modelo: z.string().trim().min(1, 'escolha o modelo do estágio').max(160),
  alvo: esquemaAlvo,
  estrategia: esquemaEstrategia,
  avancaEm: z.array(esquemaPortaoDeAvanco).transform((p) => [...new Set(p)]),
  timeoutS: z.number().int().min(5, 'tempo limite entre 5 e 600 s').max(600, 'tempo limite entre 5 e 600 s'),
  tentativas: z.number().int().min(1, 'tentativas entre 1 e 6').max(6, 'tentativas entre 1 e 6'),
  sticky: z.boolean(),
});
export type EstagioDoCombo = z.infer<typeof esquemaEstagioDoCombo>;

export const esquemaFormularioDoCombo = z.object({
  nome: esquemaNomeDoCombo,
  descricao: z.string().trim().max(200, 'descrição: no máximo 200 caracteres'),
  ativo: z.boolean(),
  estagios: z.array(esquemaEstagioDoCombo).min(1, 'o combo precisa de ao menos um estágio').max(MAX_ESTAGIOS, `no máximo ${MAX_ESTAGIOS} estágios`),
});
export type FormularioDoCombo = z.infer<typeof esquemaFormularioDoCombo>;

/** Rótulo do tipo, só para a lista (o protótipo infere do formato da linha). */
export type TipoDoCombo = 'models' | 'accounts' | 'hybrid';

// ─── Ajudantes ──────────────────────────────────────────────────────────────────────────────────────────────────

type Mundo = {
  pools: Map<string, string[]>;
  contas: Map<string, { provedorId: string; status: string; alias: string }>;
  provedores: Map<string, { modelos: string[]; contas: string[] }>;
};

async function mundo(): Promise<Mundo> {
  const [pools, contas, provedores] = await Promise.all([
    db().pool.findMany({ include: { members: { orderBy: { position: 'asc' } } } }),
    db().account.findMany({ select: { id: true, providerId: true, status: true, alias: true } }),
    db().provider.findMany({ select: { id: true, models: true } }),
  ]);
  return {
    pools: new Map(pools.map((p) => [p.id, p.members.map((m) => m.accountId)])),
    contas: new Map(contas.map((c) => [c.id, { provedorId: c.providerId, status: c.status, alias: c.alias }])),
    provedores: new Map(provedores.map((p) => [p.id, { modelos: p.models, contas: contas.filter((c) => c.providerId === p.id).map((c) => c.id) }])),
  };
}

function contasDoAlvo(alvo: Alvo, m: Mundo): string[] {
  if (alvo.type === 'pool') return m.pools.get(alvo.id) ?? [];
  if (alvo.type === 'provider') return m.provedores.get(alvo.id)?.contas ?? [];
  return alvo.ids.filter((id) => m.contas.has(id));
}

/** Contas do alvo cujo provedor serve o modelo (o planejador exige isso em estágio de combo). */
function contasQueServem(alvo: Alvo, modelo: string, m: Mundo): string[] {
  return contasDoAlvo(alvo, m).filter((id) => {
    const p = m.provedores.get(m.contas.get(id)!.provedorId);
    return p ? p.modelos.includes(modelo) || p.modelos.includes('*') : false;
  });
}

function tipoDoCombo(estagios: Array<{ modelo: string; alvo: Alvo }>, m: Mundo): TipoDoCombo {
  if (new Set(estagios.map((e) => e.modelo)).size === 1) return 'accounts';
  return estagios.some((e) => contasDoAlvo(e.alvo, m).length > 1) ? 'hybrid' : 'models';
}

async function conferir(dados: FormularioDoCombo, idAtual: string | null, m: Mundo): Promise<void> {
  if (dados.nome !== idAtual) {
    const [combo, virtual, modelo] = await Promise.all([
      db().combo.findUnique({ where: { id: dados.nome } }),
      db().virtualModel.findUnique({ where: { id: dados.nome } }),
      db().model.findUnique({ where: { id: dados.nome } }),
    ]);
    if (combo) throw new Recusa(`Já existe o combo ${dados.nome}. Escolha outro nome.`, 'Nome em uso');
    if (virtual || modelo) {
      throw new Recusa(`"${dados.nome}" já é o nome de um ${virtual ? 'modelo virtual' : 'modelo do catálogo'}: o combo esconderia ele. Escolha outro nome.`, 'Nome em uso');
    }
  }
  const problemas: string[] = [];
  dados.estagios.forEach((e, i) => {
    const n = i + 1;
    if (e.alvo.type === 'pool' && !m.pools.has(e.alvo.id)) problemas.push(`estágio ${n}: o pool não existe mais`);
    else if (e.alvo.type === 'provider' && !m.provedores.has(e.alvo.id)) problemas.push(`estágio ${n}: o provedor não existe mais`);
    else if (e.alvo.type === 'accounts' && e.alvo.ids.some((id) => !m.contas.has(id))) problemas.push(`estágio ${n}: há conta que não existe mais`);
    else if (!contasQueServem(e.alvo, e.modelo, m).length) problemas.push(`estágio ${n}: nenhuma conta do alvo serve ${e.modelo}`);
  });
  if (problemas.length) throw new Recusa(`Troque o modelo ou o alvo: ${problemas.join('; ')}.`, 'Há estágio sem conta válida');
}

function dadosDosEstagios(dados: FormularioDoCombo) {
  return dados.estagios.map((e, position) => ({
    position,
    model: e.modelo,
    target: e.alvo,
    strategy: estrategiaParaOBanco(e.estrategia),
    // O último estágio não tem portão (não há para onde avançar).
    advanceOn: position === dados.estagios.length - 1 ? [] : e.avancaEm,
    timeoutS: e.timeoutS,
    tries: e.tentativas,
    sticky: e.sticky,
  }));
}

const resumo = (d: FormularioDoCombo) => ({ nome: d.nome, ativo: d.ativo, estagios: d.estagios.map((e) => `${e.modelo} → ${e.alvo.type}`) });

function mudou(): void {
  invalidarFoto();
  esquecerChaves();
}

// ─── Operações ──────────────────────────────────────────────────────────────────────────────────────────────────

export async function criarCombo(dados: FormularioDoCombo, ator: Ator): Promise<{ id: string }> {
  const m = await mundo();
  await conferir(dados, null, m);
  await db().combo.create({
    data: { id: dados.nome, description: dados.descricao, active: dados.ativo, kind: tipoDoCombo(dados.estagios, m), stages: { create: dadosDosEstagios(dados) } },
  });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'combo.criado', alvo: dados.nome, detalhe: `${dados.estagios.length} estágio(s)`, ip: ator.ip, depois: resumo(dados) });
  return { id: dados.nome };
}

/** Quem cita o combo pelo nome: chaves (liberado ou fixo), modelos virtuais e regras que trocam o pedido por ele. */
async function referencias(id: string) {
  const [chaves, virtuais, regras] = await Promise.all([db().apiKey.findMany({ where: { status: 'active' } }), db().virtualModel.findMany(), db().rule.findMany()]);
  return {
    chaves: chaves.flatMap((k) => {
      const modelos = esquemaModelosDaChave.safeParse(k.models);
      return modelos.success && (modelos.data.combos.includes(id) || modelos.data.forced === id) ? [{ id: k.id, nome: k.name, modelos: modelos.data }] : [];
    }),
    virtuais: virtuais.flatMap((v) => {
      const alvos = esquemaAlvosDoModeloVirtual.safeParse(v.targets);
      return alvos.success && alvos.data.some((a) => a.type === 'combo' && a.id === id) ? [{ id: v.id, alvos: alvos.data }] : [];
    }),
    regras: regras.flatMap((r) => {
      const acao = esquemaAcao.safeParse(r.action);
      return acao.success && acao.data.tipo === 'route' && acao.data.para === id ? [{ id: r.id, nome: r.name }] : [];
    }),
  };
}

export async function editarCombo(id: string, dados: FormularioDoCombo, ator: Ator): Promise<{ id: string }> {
  const antes = await db().combo.findUnique({ where: { id }, include: { stages: { orderBy: { position: 'asc' } } } });
  if (!antes) throw new Recusa('Este combo não existe mais. Ele pode ter sido excluído ou renomeado.', 'Combo não encontrado');
  const m = await mundo();
  await conferir(dados, id, m);
  const renomeado = dados.nome !== id;
  const refs = renomeado ? await referencias(id) : { chaves: [], virtuais: [], regras: [] };
  await db().$transaction([
    // Renomear = trocar a chave primária; os estágios acompanham pelo ON UPDATE CASCADE.
    db().combo.update({ where: { id }, data: { id: dados.nome, description: dados.descricao, active: dados.ativo, kind: tipoDoCombo(dados.estagios, m) } }),
    db().comboStage.deleteMany({ where: { comboId: dados.nome } }),
    db().comboStage.createMany({ data: dadosDosEstagios(dados).map((e) => ({ ...e, comboId: dados.nome })) }),
    ...refs.chaves.map((k) =>
      db().apiKey.update({
        where: { id: k.id },
        data: { models: { ...k.modelos, combos: k.modelos.combos.map((c) => (c === id ? dados.nome : c)), forced: k.modelos.forced === id ? dados.nome : k.modelos.forced } },
      }),
    ),
    ...refs.virtuais.map((v) => db().virtualModel.update({ where: { id: v.id }, data: { targets: v.alvos.map((a) => (a.type === 'combo' && a.id === id ? { ...a, id: dados.nome } : a)) } })),
    ...refs.regras.map((r) => db().rule.update({ where: { id: r.id }, data: { action: { tipo: 'route', para: dados.nome } } })),
  ]);
  mudou();
  const anterior: FormularioDoCombo = {
    nome: antes.id,
    descricao: antes.description,
    ativo: antes.active,
    estagios: antes.stages.map((e) => ({ modelo: e.model, alvo: e.target as Alvo, estrategia: estrategiaDoBanco(e.strategy), avancaEm: e.advanceOn as EstagioDoCombo['avancaEm'], timeoutS: e.timeoutS, tentativas: e.tries, sticky: e.sticky })),
  };
  const citacoes = refs.chaves.length + refs.virtuais.length + refs.regras.length;
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: renomeado ? 'combo.renomeado' : 'combo.editado',
    alvo: dados.nome,
    detalhe: renomeado ? `era ${id}; ${citacoes} citação(ões) atualizada(s)` : `${dados.estagios.length} estágio(s)`,
    ip: ator.ip,
    antes: resumo(anterior),
    depois: resumo(dados),
  });
  return { id: dados.nome };
}

export async function alternarCombo(id: string, ativo: boolean, ator: Ator): Promise<void> {
  const combo = await db().combo.findUnique({ where: { id } });
  if (!combo) throw new Recusa('Este combo não existe mais.', 'Combo não encontrado');
  if (combo.active === ativo) return;
  await db().combo.update({ where: { id }, data: { active: ativo } });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: ativo ? 'combo.ligado' : 'combo.desligado', alvo: id, ip: ator.ip, antes: { ativo: combo.active }, depois: { ativo } });
}

/** Cópia desligada (para mexer sem afetar quem usa o original), com nome livre. */
export async function duplicarCombo(id: string, ator: Ator): Promise<{ id: string }> {
  const combo = await db().combo.findUnique({ where: { id }, include: { stages: { orderBy: { position: 'asc' } } } });
  if (!combo) throw new Recusa('Este combo não existe mais.', 'Combo não encontrado');
  const base = `${id}-copia`.slice(0, 34);
  let novo = base;
  for (let n = 2; await db().combo.findUnique({ where: { id: novo } }); n++) novo = `${base}-${n}`;
  await db().combo.create({
    data: {
      id: novo,
      description: combo.description,
      kind: combo.kind,
      active: false,
      stages: { create: combo.stages.map(({ position, model, target, strategy, advanceOn, timeoutS, tries, sticky }) => ({ position, model, target: target as object, strategy, advanceOn, timeoutS, tries, sticky })) },
    },
  });
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'combo.duplicado', alvo: novo, detalhe: `cópia de ${id}, nasce desligada`, ip: ator.ip });
  return { id: novo };
}

/**
 * Exclui o combo e tira das chaves (liberado ou fixo: a chave perde o acesso, nunca ganha outro). Modelo virtual ou
 * regra que manda para ele RECUSA a exclusão: trocar o destino deles é decisão de quem configurou.
 */
export async function excluirCombo(id: string, ator: Ator): Promise<{ chaves: number }> {
  const combo = await db().combo.findUnique({ where: { id } });
  if (!combo) throw new Recusa('Este combo não existe mais.', 'Combo não encontrado');
  const refs = await referencias(id);
  const bloqueios = [...refs.virtuais.map((v) => `modelo virtual ${v.id}`), ...refs.regras.map((r) => `regra "${r.nome}"`)];
  if (bloqueios.length) throw new Recusa(`O combo é o destino de: ${bloqueios.join('; ')}. Troque o destino deles antes de excluir.`, 'O combo ainda é usado');
  await db().$transaction([
    ...refs.chaves.map((k) =>
      db().apiKey.update({ where: { id: k.id }, data: { models: { ...k.modelos, combos: k.modelos.combos.filter((c) => c !== id), forced: k.modelos.forced === id ? null : k.modelos.forced } } }),
    ),
    db().combo.delete({ where: { id } }),
  ]);
  mudou();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'combo.excluido', alvo: id, detalhe: `saiu de ${refs.chaves.length} chave(s)`, ip: ator.ip, antes: { ativo: combo.active } });
  return { chaves: refs.chaves.length };
}

// ─── Leitura para as telas ──────────────────────────────────────────────────────────────────────────────────────

const ATENDENDO = new Set(['ok', 'warn']);

export async function listarCombos(agora = Date.now()) {
  const desde = new Date(agora - DIA);
  const [combos, m, uso, desvios, vivo] = await Promise.all([
    db().combo.findMany({ orderBy: { id: 'asc' }, include: { stages: { orderBy: { position: 'asc' } } } }),
    mundo(),
    db().requestLog.groupBy({ by: ['comboId'], where: { comboId: { not: null }, at: { gte: desde } }, _count: { _all: true } }),
    // Desvio = a requisição foi servida por um estágio depois do primeiro.
    db().$queryRaw<Array<{ comboId: string; n: bigint }>>`
      SELECT r."comboId", count(DISTINCT r.id) AS n FROM "RequestLog" r JOIN "RequestAttempt" a ON a."requestId" = r.id
      WHERE r."comboId" IS NOT NULL AND r.at >= ${desde} AND a.outcome = 'ok' AND a."stageIndex" > 0
      GROUP BY r."comboId"`,
    obterFoto().then((f) => estadoVivo().sobrepor(f.foto, agora)),
  ]);
  const status = new Map(vivo.contas.map((c) => [c.id, c.status]));
  const usos = new Map(uso.map((u) => [u.comboId!, u._count._all]));
  const desviados = new Map(desvios.map((d) => [d.comboId, Number(d.n)]));
  return combos.map((c) => {
    const estagios = c.stages.map((e) => {
      const alvo = e.target as Alvo;
      const servem = contasQueServem(alvo, e.model, m);
      return { modelo: e.model, contas: servem.length, atendendo: servem.filter((id) => ATENDENDO.has(status.get(id) ?? m.contas.get(id)!.status)).length };
    });
    return {
      id: c.id,
      descricao: c.description,
      ativo: c.active,
      tipo: tipoDoCombo(c.stages.map((e) => ({ modelo: e.model, alvo: e.target as Alvo })), m),
      estagios,
      requisicoes24h: usos.get(c.id) ?? 0,
      desvios24h: desviados.get(c.id) ?? 0,
    };
  });
}

export type ComboNaLista = Awaited<ReturnType<typeof listarCombos>>[number];

/** O que o construtor precisa para montar os estágios no navegador: pools, provedores com contas e modelos. */
export async function dadosDoConstrutor(agora = Date.now()) {
  const [pools, provedores, modelos, vivo] = await Promise.all([
    db().pool.findMany({ orderBy: { name: 'asc' }, include: { members: { orderBy: { position: 'asc' } } } }),
    db().provider.findMany({ orderBy: { name: 'asc' }, include: { accounts: { orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] } } }),
    db().model.findMany({ orderBy: { id: 'asc' }, select: { id: true, name: true } }),
    obterFoto().then((f) => estadoVivo().sobrepor(f.foto, agora)),
  ]);
  const status = new Map(vivo.contas.map((c) => [c.id, c.status]));
  const nomes = new Map(modelos.map((x) => [x.id, x.name]));
  const todos = [...new Set([...modelos.map((x) => x.id), ...provedores.flatMap((p) => p.models.filter((x) => x !== '*'))])].sort();
  return {
    pools: pools.map((p) => ({ id: p.id, nome: p.name, membros: p.members.map((x) => x.accountId) })),
    provedores: provedores.map((p) => ({
      id: p.id,
      nome: p.name,
      modelos: p.models,
      contas: p.accounts.map((a) => ({ id: a.id, alias: a.alias, rotulo: a.label, status: status.get(a.id) ?? a.status })),
    })),
    modelos: todos.map((id) => ({ id, nome: nomes.get(id) ?? null })),
  };
}

export type DadosDoConstrutor = Awaited<ReturnType<typeof dadosDoConstrutor>>;

export async function comboParaEditar(id: string) {
  const c = await db().combo.findUnique({ where: { id }, include: { stages: { orderBy: { position: 'asc' } } } });
  if (!c) return null;
  const refs = await referencias(id);
  const formulario: FormularioDoCombo = {
    nome: c.id,
    descricao: c.description,
    ativo: c.active,
    estagios: c.stages.map((e) => ({
      modelo: e.model,
      alvo: e.target as Alvo,
      estrategia: estrategiaDoBanco(e.strategy),
      avancaEm: e.advanceOn as EstagioDoCombo['avancaEm'],
      timeoutS: e.timeoutS,
      tentativas: e.tries,
      sticky: e.sticky,
    })),
  };
  return { formulario, chaves: refs.chaves.map((k) => k.nome), destinoDe: [...refs.virtuais.map((v) => `modelo virtual ${v.id}`), ...refs.regras.map((r) => `regra "${r.nome}"`)] };
}
