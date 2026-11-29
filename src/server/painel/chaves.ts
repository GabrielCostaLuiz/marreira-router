// Chaves de API no painel: o que a tela lista e as operações (criar, editar escopo, rotacionar, revogar). O valor da
// chave aparece UMA vez (criação e rotação); o banco guarda só o hash. Toda operação audita (sem segredo) e esquece o
// cache curto do proxy, para revogação e escopo novo valerem na próxima requisição.
import { z } from 'zod';
import { alcanceDoEscopo } from '@/engine/escopo';
import { esquemaEscopoDaChave, esquemaLimitesDaChave, esquemaModelosDaChave, esquemaSegurancaDaChave } from '@/engine/esquemas';
import { cidrValido } from '@/engine/rede';
import { auditar } from '@/server/auditoria';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { chaveDoBanco, obterFoto } from '@/server/foto';
import { esquecerChaves, inicioDoDiaEDoMes } from '@/server/proxy/chave';
import { Recusa, type Ator } from './acao';
import { regra } from './validacao';

const DIA = 86_400_000;

// ─── Formulário ─────────────────────────────────────────────────────────────────────────────────────────────────

const listaDeTexto = z.array(z.string().trim().min(1));

export const esquemaFormularioDaChave = z.object({
  nome: z.string().trim().min(1, regra('nomeDaChave')).max(60, regra('ateCaracteres', { max: 60 })),
  responsavel: z.string().trim().max(80).nullable(),
  escopo: esquemaEscopoDaChave,
  modelos: esquemaModelosDaChave,
  limites: esquemaLimitesDaChave,
  seguranca: esquemaSegurancaDaChave.extend({
    ips: listaDeTexto.refine((ips) => ips.every(cidrValido), { message: regra('ipInvalido') }),
  }),
  /** 0 = nunca expira; -1 = manter a validade atual (só na edição). */
  expiraEmDias: z.number().int().min(-1).max(3650),
});
export type FormularioDaChave = z.infer<typeof esquemaFormularioDaChave>;

/** Confere as referências (contas, pools, combos) e que a chave alcança ao menos uma conta. */
async function conferirReferencias(dados: FormularioDaChave): Promise<number> {
  const [contas, pools, combos] = await Promise.all([
    db().account.findMany({ select: { id: true, providerId: true, tags: true } }),
    db().pool.findMany({ select: { id: true, members: { select: { accountId: true } } } }),
    db().combo.findMany({ select: { id: true } }),
  ]);
  for (const [provedor, noProvedor] of Object.entries(dados.escopo.providers)) {
    if (noProvedor.mode !== 'selected') continue;
    const estranha = noProvedor.accounts.find((id) => !contas.some((c) => c.id === id && c.providerId === provedor));
    if (estranha) throw new Recusa('chaveContaForaDoProvedor', { conta: estranha, provedor });
  }
  const poolEstranho = dados.escopo.pools.find((p) => !pools.some((x) => x.id === p));
  if (poolEstranho) throw new Recusa('chavePoolSumiu', { pool: poolEstranho });
  const comboEstranho = dados.modelos.combos.find((c) => !combos.some((x) => x.id === c));
  if (comboEstranho) throw new Recusa('chaveComboSumiu', { combo: comboEstranho });
  const alcance = alcanceDoEscopo(
    dados.escopo,
    contas.map((c) => ({ id: c.id, provedorId: c.providerId, tags: c.tags })),
    pools.map((p) => ({ id: p.id, membros: p.members.map((m) => m.accountId) })),
  );
  const existentes = [...alcance].filter((id) => contas.some((c) => c.id === id)).length;
  if (!existentes) throw new Recusa('chaveSemAlcance');
  return existentes;
}

const colunas = (d: FormularioDaChave) => ({
  name: d.nome,
  ownerName: d.responsavel,
  scope: d.escopo,
  models: d.modelos,
  limits: d.limites,
  security: d.seguranca,
});

/** O que vai para a auditoria: tudo menos o segredo (que nem existe aqui) e sem o hash. */
const resumo = (linha: { name: string; prefix: string; last4: string; scope: unknown; models: unknown; limits: unknown; security: unknown; expiresAt: Date | null; status: string }) => ({
  nome: linha.name,
  chave: `${linha.prefix}…${linha.last4}`,
  status: linha.status,
  expira: linha.expiresAt?.toISOString() ?? null,
  escopo: linha.scope,
  modelos: linha.models,
  limites: linha.limits,
  seguranca: linha.security,
});

// ─── Operações ──────────────────────────────────────────────────────────────────────────────────────────────────

export async function criarChave(dados: FormularioDaChave, ator: Ator, agora = Date.now()): Promise<{ id: string; valor: string }> {
  if (dados.expiraEmDias < 0) throw new Recusa('chaveSemExpiracao');
  const contas = await conferirReferencias(dados);
  const gerada = gerarChaveDeApi();
  const linha = await db().apiKey.create({
    data: {
      ...colunas(dados),
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      expiresAt: dados.expiraEmDias ? new Date(agora + dados.expiraEmDias * DIA) : null,
    },
  });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'chave.criada', alvo: linha.name, detalhe: (t) => t.chave.alcance(contas), ip: ator.ip, depois: resumo(linha) });
  return { id: linha.id, valor: gerada.valor };
}

async function chaveAtiva(id: string) {
  const linha = await db().apiKey.findUnique({ where: { id } });
  if (!linha || linha.rotatedFromId) throw new Recusa('chaveNaoExiste');
  if (linha.status !== 'active') throw new Recusa('chaveRevogada');
  return linha;
}

export async function editarChave(id: string, dados: FormularioDaChave, ator: Ator, agora = Date.now()): Promise<{ contas: number }> {
  const antes = await chaveAtiva(id);
  const contas = await conferirReferencias(dados);
  // Editar sem mexer na validade mantém a data atual; trocar o prazo conta a partir de agora.
  const expiresAt = dados.expiraEmDias === -1 ? antes.expiresAt : dados.expiraEmDias ? new Date(agora + dados.expiraEmDias * DIA) : null;
  const depois = await db().apiKey.update({ where: { id }, data: { ...colunas(dados), expiresAt } });
  esquecerChaves();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'chave.editada', alvo: depois.name, detalhe: (t) => t.chave.alcance(contas), ip: ator.ip, antes: resumo(antes), depois: resumo(depois) });
  return { contas };
}

export const JANELAS_DE_TROCA = [0, 1, 24, 168] as const;

/**
 * Valor novo para a MESMA chave (id, histórico e orçamento seguem nela). O valor anterior vira uma linha revogada
 * que aponta para a chave e autentica como ela até o fim da janela; janela 0 = o valor anterior morre agora.
 */
export async function rotacionarChave(id: string, horasDeTroca: number, ator: Ator, agora = Date.now()): Promise<{ valor: string; anteriorAte: Date | null }> {
  if (!(JANELAS_DE_TROCA as readonly number[]).includes(horasDeTroca)) throw new Recusa('chaveJanelaInvalida');
  const chave = await chaveAtiva(id);
  const gerada = gerarChaveDeApi();
  const anteriorAte = horasDeTroca ? new Date(agora + horasDeTroca * 3_600_000) : null;
  await db().$transaction(async (tx) => {
    // Faxina: valores anteriores de rotações passadas que já venceram.
    await tx.apiKey.deleteMany({ where: { rotatedFromId: id, graceUntil: { lt: new Date(agora) } } });
    await tx.apiKey.update({ where: { id }, data: { hash: cofre().hashDaChaveDeApi(gerada.valor), prefix: gerada.prefixo, last4: gerada.ultimos4 } });
    if (anteriorAte) {
      await tx.apiKey.create({
        data: {
          name: `${chave.name} (valor anterior)`,
          prefix: chave.prefix,
          last4: chave.last4,
          hash: chave.hash,
          status: 'revoked',
          graceUntil: anteriorAte,
          rotatedFromId: id,
          ownerName: chave.ownerName,
          scope: chave.scope ?? {},
          models: chave.models ?? {},
          limits: chave.limits ?? {},
          security: chave.security ?? {},
        },
      });
    }
  });
  esquecerChaves();
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'chave.rotacionada',
    alvo: chave.name,
    detalhe: (t) => (anteriorAte ? t.chave.valeMais(`${chave.prefix}…${chave.last4}`, horasDeTroca) : t.chave.encerrada(`${chave.prefix}…${chave.last4}`)),
    ip: ator.ip,
    antes: { chave: `${chave.prefix}…${chave.last4}` },
    depois: { chave: `${gerada.prefixo}…${gerada.ultimos4}` },
  });
  return { valor: gerada.valor, anteriorAte };
}

export async function revogarChave(id: string, ator: Ator, agora = Date.now()): Promise<void> {
  const chave = await chaveAtiva(id);
  await db().$transaction([
    db().apiKey.update({ where: { id }, data: { status: 'revoked', graceUntil: null } }),
    // Valores anteriores em janela de troca morrem junto.
    db().apiKey.updateMany({ where: { rotatedFromId: id }, data: { graceUntil: new Date(agora) } }),
  ]);
  esquecerChaves();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'chave.revogada', alvo: chave.name, detalhe: `${chave.prefix}…${chave.last4}`, ip: ator.ip, antes: { status: 'active' }, depois: { status: 'revoked' } });
}

// ─── Consultas ──────────────────────────────────────────────────────────────────────────────────────────────────

export type ContaParaEscopo = { id: string; provedorId: string; alias: string; rotulo: string; plano: string | null; status: string; tags: string[] };
export type ProvedorParaEscopo = { id: string; nome: string; tipo: string; autoRoute: boolean; contas: ContaParaEscopo[] };

/** O que o formulário de chave precisa: provedores com contas, pools, combos, modelos e a equipe. */
export async function dadosDoFormulario() {
  const [provedores, pools, combos, modelos, virtuais, equipe] = await Promise.all([
    db().provider.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, upstreamId: true, name: true, kind: true, autoRoute: true, accounts: { orderBy: [{ priority: 'asc' }, { alias: 'asc' }], select: { id: true, alias: true, label: true, plan: true, status: true, tags: true } } },
    }),
    db().pool.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, members: { select: { accountId: true } } } }),
    db().combo.findMany({ orderBy: { id: 'asc' }, select: { id: true, description: true } }),
    db().model.findMany({ orderBy: { id: 'asc' }, select: { id: true } }),
    db().virtualModel.findMany({ orderBy: { id: 'asc' }, select: { id: true } }),
    db().user.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
  ]);
  return {
    provedores: provedores.map(
      (p): ProvedorParaEscopo => ({
        id: p.id,
        nome: p.name,
        tipo: p.kind,
        autoRoute: p.autoRoute,
        contas: p.accounts.map((a) => ({ id: a.id, provedorId: p.id, alias: a.alias, rotulo: a.label, plano: a.plan, status: a.status, tags: a.tags })),
      }),
    ),
    /** A instância tem ElevenLabs: o formulário mostra o nível da API nativa dele. */
    elevenlabs: provedores.some((p) => p.upstreamId === 'elevenlabs'),
    /** A política da instância, que é a base do que a chave herda. */
    compressao: (await obterFoto()).configuracao.compressao,
    pools: pools.map((p) => ({ id: p.id, nome: p.name, membros: p.members.map((m) => m.accountId) })),
    combos: combos.map((c) => ({ id: c.id, descricao: c.description })),
    modelos: modelos.map((m) => m.id),
    virtuais: virtuais.map((v) => v.id),
    equipe: equipe.map((u) => u.name),
  };
}
export type DadosDoFormulario = Awaited<ReturnType<typeof dadosDoFormulario>>;

/** Para a tela de edição: a chave no formato do formulário (sem nada secreto). */
export async function chaveParaEditar(id: string) {
  const linha = await db().apiKey.findUnique({ where: { id } });
  if (!linha || linha.rotatedFromId) return null;
  const c = chaveDoBanco(linha);
  return { id: linha.id, status: linha.status, nome: linha.name, responsavel: linha.ownerName, escopo: c.escopo, modelos: c.modelos, limites: c.limites, seguranca: c.seguranca, expiraEm: linha.expiresAt };
}

async function contasEPools() {
  const { foto } = await obterFoto();
  return { contas: foto.contas, pools: foto.pools, provedores: foto.provedores };
}

export async function listarChaves(agora = Date.now()) {
  const [{ foto, configuracao }, linhas] = await Promise.all([obterFoto(), db().apiKey.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }] })]);
  const principais = linhas.filter((l) => !l.rotatedFromId);
  const { mes } = inicioDoDiaEDoMes(agora, configuracao.prefs.tz);
  const gastos = await db().usageDaily.groupBy({ by: ['keyId'], where: { day: { gte: new Date(`${mes}T00:00:00Z`) } }, _sum: { costUsd: true } });
  return principais.map((l) => {
    const c = chaveDoBanco(l);
    const alcance = [...alcanceDoEscopo(c.escopo, foto.contas, foto.pools)].filter((id) => foto.contas.some((x) => x.id === id));
    const porProvedor = foto.provedores
      .map((p) => ({ id: p.id, nome: p.nome, alcancadas: alcance.filter((id) => foto.contas.find((x) => x.id === id)?.provedorId === p.id).length, total: foto.contas.filter((x) => x.provedorId === p.id).length, todas: c.escopo.providers[p.id]?.mode === 'all' }))
      .filter((p) => p.alcancadas > 0);
    const anterior = linhas.filter((x) => x.rotatedFromId === l.id && x.graceUntil && x.graceUntil.getTime() > agora).sort((a, b) => b.graceUntil!.getTime() - a.graceUntil!.getTime())[0];
    return {
      id: l.id,
      nome: l.name,
      prefixo: l.prefix,
      ultimos4: l.last4,
      responsavel: l.ownerName,
      status: l.status,
      expiraEm: l.expiresAt,
      usadaEm: l.lastUsedAt,
      ultimoIp: l.lastIp,
      escopo: c.escopo,
      modelos: c.modelos,
      limites: c.limites,
      seguranca: c.seguranca,
      porProvedor,
      contasNoAlcance: alcance.length,
      gastoNoMesUsd: Number(gastos.find((g) => g.keyId === l.id)?._sum.costUsd ?? 0),
      anteriorValeAte: anterior?.graceUntil ?? null,
      criadaEm: l.createdAt,
    };
  });
}
export type ChaveNaLista = Awaited<ReturnType<typeof listarChaves>>[number];

/** Com menos pedidos que isto, a média de saída não diz nada. */
const MINIMO_PARA_MEDIA = 10;

/** `comRequisicoes`: só quem tem `requisicoes.ver` lê as últimas requisições (modelo, conta, status), como na tela delas. */
export async function detalheDaChave(id: string, agora = Date.now(), { comRequisicoes = true }: { comRequisicoes?: boolean } = {}) {
  const lista = await listarChaves(agora);
  const chave = lista.find((k) => k.id === id);
  if (!chave) return null;
  const desde = new Date(agora - DIA);
  const [uso, recentes, { contas, provedores }, medias] = await Promise.all([
    db().requestLog.aggregate({ where: { keyId: id, at: { gte: desde } }, _count: true, _sum: { inputTokens: true, outputTokens: true } }),
    comRequisicoes
      ? db().requestLog.findMany({ where: { keyId: id }, orderBy: { at: 'desc' }, take: 8, select: { id: true, at: true, requestedModel: true, servedAccountId: true, servedModel: true, status: true, blockReason: true } })
      : null,
    contasEPools(),
    // Saída média com e sem a resposta concisa (só pedido servido e com uso relatado).
    db().$queryRaw<Array<{ concisa: boolean; media: number | null; n: bigint }>>`
      SELECT coalesce(compression->>'concisa', 'desligada') <> 'desligada' AS concisa, avg("outputTokens")::float8 AS media, count(*) AS n
      FROM "RequestLog" WHERE "keyId" = ${id} AND status BETWEEN 200 AND 299 AND "outputTokens" > 0 AND NOT "usageEstimated"
      GROUP BY 1`,
  ]);
  const media = (concisa: boolean) => medias.find((m) => m.concisa === concisa && Number(m.n) >= MINIMO_PARA_MEDIA)?.media ?? null;
  const alcance = alcanceDoEscopo(chave.escopo, contas, (await obterFoto()).foto.pools);
  const ref = (contaId: string | null) => {
    const conta = contas.find((c) => c.id === contaId);
    return conta ? `${conta.provedorId}@${conta.alias}` : null;
  };
  return {
    chave,
    requisicoes24h: uso._count,
    tokens24h: (uso._sum.inputTokens ?? 0) + (uso._sum.outputTokens ?? 0),
    recentes: recentes?.map((r) => ({ ...r, conta: ref(r.servedAccountId) })) ?? null,
    /** Null = poucos pedidos para dizer alguma coisa. */
    saidaMedia: { concisa: media(true), normal: media(false) },
    alcance: provedores
      .map((p) => ({ id: p.id, nome: p.nome, contas: contas.filter((c) => c.provedorId === p.id && alcance.has(c.id)).map((c) => ({ id: c.id, alias: c.alias, rotulo: c.rotulo, status: c.status })), total: contas.filter((c) => c.provedorId === p.id).length }))
      .filter((p) => p.contas.length),
  };
}
