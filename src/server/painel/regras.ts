// Regras no painel: condições sobre a requisição (cliente, modelo, formato, tokens, imagem, horário, chave, orçamento),
// avaliadas em ordem ANTES do combo, com uma ação (trocar a rota, exigir capacidade/contexto, preferir contas). A forma
// é a do motor (`src/engine/regras.ts`): o que o painel grava é exatamente o que o planejador lê.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { z } from 'zod';
import { esquemaCondicoes, esquemaAcao, type Acao, type Condicao } from '@/engine/regras';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { Recusa, type Ator } from './acao';
import type { FontesDeModelo } from '@/components/seletor-lista';
import { regra } from './validacao';

export const esquemaDaRegra = z.object({
  nome: z.string().trim().min(1, regra('nomeDaRegra')).max(80),
  nota: z.string().trim().max(300).default(''),
  ativa: z.boolean().default(true),
  condicoes: esquemaCondicoes.max(8, regra('condicoesDemais', { max: 8 })),
  acao: esquemaAcao,
});
export type FormularioDaRegra = z.infer<typeof esquemaDaRegra>;

async function conferir(d: FormularioDaRegra): Promise<void> {
  const ids = d.condicoes.flatMap((c) => (c.campo === 'key' ? c.valor : []));
  if (ids.length) {
    const existem = await db().apiKey.count({ where: { id: { in: [...new Set(ids)] } } });
    if (existem !== new Set(ids).size) throw new Recusa('regraChaveSumiu');
  }
}

const resumo = (d: FormularioDaRegra) => ({ nome: d.nome, ativa: d.ativa, condicoes: d.condicoes, acao: d.acao });

export async function criarRegra(dados: FormularioDaRegra, ator: Ator): Promise<{ id: string }> {
  await conferir(dados);
  const ultima = await db().rule.aggregate({ _max: { position: true } });
  const regra = await db().rule.create({
    data: { name: dados.nome, note: dados.nota, active: dados.ativa, position: (ultima._max.position ?? -1) + 1, conditions: dados.condicoes, action: dados.acao },
  });
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'regra.criada', alvo: regra.id, detalhe: dados.nome, ip: ator.ip, depois: resumo(dados) });
  return { id: regra.id };
}

export async function editarRegra(id: string, dados: FormularioDaRegra, ator: Ator): Promise<void> {
  const antes = await db().rule.findUnique({ where: { id } });
  if (!antes) throw new Recusa('regraNaoExiste');
  await conferir(dados);
  await db().rule.update({ where: { id }, data: { name: dados.nome, note: dados.nota, active: dados.ativa, conditions: dados.condicoes, action: dados.acao } });
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'regra.editada', alvo: id, detalhe: dados.nome, ip: ator.ip, antes: { nome: antes.name, ativa: antes.active, condicoes: antes.conditions, acao: antes.action }, depois: resumo(dados) });
}

export async function alternarRegra(id: string, ativa: boolean, ator: Ator): Promise<void> {
  const antes = await db().rule.findUnique({ where: { id } });
  if (!antes) throw new Recusa('regraNaoExiste');
  await db().rule.update({ where: { id }, data: { active: ativa } });
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: ativa ? 'regra.ligada' : 'regra.desligada', alvo: id, detalhe: antes.name, ip: ator.ip, antes: { ativa: antes.active }, depois: { ativa } });
}

/** Troca a regra de lugar com a vizinha (a ordem decide qual troca de rota vence). */
export async function moverRegra(id: string, direcao: -1 | 1, ator: Ator): Promise<void> {
  const todas = await db().rule.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true, position: true } });
  const i = todas.findIndex((r) => r.id === id);
  if (i < 0) throw new Recusa('regraNaoExiste');
  const j = i + direcao;
  if (j < 0 || j >= todas.length) return;
  const [a, b] = [todas[i]!, todas[j]!];
  // Posições renumeradas 0..n-1 de uma vez: buracos de exclusões antigas não atrapalham a troca.
  const nova = todas.map((r) => r.id);
  [nova[i], nova[j]] = [nova[j]!, nova[i]!];
  await db().$transaction(nova.map((rid, posicao) => db().rule.update({ where: { id: rid }, data: { position: posicao } })));
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'regra.movida', alvo: id, detalhe: (t) => (direcao < 0 ? t.regra.acima(a.name, b.name) : t.regra.abaixo(a.name, b.name)), ip: ator.ip, antes: { posicao: i + 1 }, depois: { posicao: j + 1 } });
}

export async function excluirRegra(id: string, ator: Ator): Promise<void> {
  const antes = await db().rule.findUnique({ where: { id } });
  if (!antes) throw new Recusa('regraNaoExiste');
  await db().rule.delete({ where: { id } });
  invalidarFoto();
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'regra.excluida', alvo: id, detalhe: antes.name, ip: ator.ip, antes: { nome: antes.name, condicoes: antes.conditions, acao: antes.action } });
}

// ─── Leitura para a tela ────────────────────────────────────────────────────────────────────────────────────────

export async function listarRegras(agora = Date.now()) {
  const desde = new Date(agora - 86_400_000);
  const t = textosDoPainel[await idiomaDoPedido()];
  const [regras, aplicadas, chaves, combos, virtuais, provedores] = await Promise.all([
    db().rule.findMany({ orderBy: { position: 'asc' } }),
    // Quantas requisições cada regra afetou em 24 h, pelo `regraId` do passo que o planejador grava no rastro (o título
    // muda de idioma e de nome). Rastro de antes do `regraId` só tem o título "Regra: <nome>": sai quando o registro
    // dele vencer, e até lá conta pelo nome atual.
    db().$queryRaw<Array<{ regra: string | null; titulo: string | null; n: bigint }>>`
      SELECT e->>'regraId' AS regra, CASE WHEN e->>'regraId' IS NULL THEN e->>'titulo' END AS titulo, count(DISTINCT r.id) AS n
      FROM "RequestLog" r, jsonb_array_elements(r.trace) e
      WHERE r.at >= ${desde} AND jsonb_typeof(r.trace) = 'array' AND e->>'tipo' = 'regra' AND e->>'estado' = 'info'
        AND (e->>'regraId' IS NOT NULL OR e->>'titulo' LIKE 'Regra: %')
      GROUP BY 1, 2`,
    db().apiKey.findMany({ orderBy: [{ status: 'asc' }, { name: 'asc' }], select: { id: true, name: true, status: true } }),
    db().combo.findMany({ orderBy: { id: 'asc' }, select: { id: true } }),
    db().virtualModel.findMany({ orderBy: { id: 'asc' }, select: { id: true } }),
    db().provider.findMany({ select: { id: true, models: true } }),
  ]);
  const vezes = (regra: { id: string; name: string }) =>
    aplicadas.reduce((s, a) => s + (a.regra === regra.id || (a.regra === null && a.titulo === `Regra: ${regra.name}`) ? Number(a.n) : 0), 0);
  return {
    regras: regras.map((r) => {
      const condicoes = esquemaCondicoes.safeParse(r.conditions);
      const acao = esquemaAcao.safeParse(r.action);
      return {
        id: r.id,
        nome: r.name,
        nota: r.note,
        ativa: r.active,
        // Regra gravada fora da forma (edição manual no banco) aparece marcada e não vale: o planejador também a ignora.
        valida: condicoes.success && acao.success,
        condicoes: condicoes.success ? condicoes.data : ([] as Condicao[]),
        acao: acao.success ? acao.data : null as Acao | null,
        vezes24h: vezes(r),
      };
    }),
    opcoes: {
      chaves: chaves.map((k) => ({ id: k.id, nome: k.status === 'active' ? k.name : t.chaveRevogada(k.name) })),
      destinos: {
        combos: combos.map((c) => c.id),
        virtuais: virtuais.map((v) => v.id),
        diretos: provedores.flatMap((p) => p.models.filter((m) => m !== '*').map((m) => `${p.id}/${m}`)),
      } satisfies FontesDeModelo,
    },
  };
}

export type RegraDaLista = Awaited<ReturnType<typeof listarRegras>>['regras'][number];
export type OpcoesDasRegras = Awaited<ReturnType<typeof listarRegras>>['opcoes'];
