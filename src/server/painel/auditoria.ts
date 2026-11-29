// Registro de auditoria (aba Auditoria das Configurações): toda mudança de configuração e toda entrada no painel, com
// quem, quando, de onde e o antes/depois. Só leitura: o painel não apaga nada daqui (a faxina da retenção também não).
import { ASSUNTOS_DA_AUDITORIA, rotuloDaAcao, type AssuntoDaAuditoria } from '@/lib/auditoria-texto';
import { textosDasConfiguracoes } from '@/i18n/configuracoes';
import type { Idioma } from '@/i18n/idioma';
import type { FiltrosDaAuditoriaNaUrl } from '@/lib/url';
import { db } from '@/server/db';
import { celulaCsv } from './requisicoes';

export const ITENS_POR_PAGINA = 50;
export const LIMITE_DO_CSV_DA_AUDITORIA = 10_000;

export type FiltrosDaAuditoria = { assunto: AssuntoDaAuditoria | null; pessoa: string | null; antes: string | null };

export function filtrosDaAuditoria(params: Record<string, string | string[] | undefined>): FiltrosDaAuditoria {
  const um = (k: string) => (typeof params[k] === 'string' ? (params[k] as string).trim() : '');
  const assunto = um('assunto');
  return {
    // `Object.hasOwn`, não `in`: `?assunto=constructor` passava no `in` e a tela (e o CSV) respondiam 500.
    assunto: Object.hasOwn(ASSUNTOS_DA_AUDITORIA, assunto) ? (assunto as AssuntoDaAuditoria) : null,
    pessoa: um('pessoa').slice(0, 120) || null,
    antes: um('antes').slice(0, 64) || null,
  };
}

export function paraUrl(f: FiltrosDaAuditoria): FiltrosDaAuditoriaNaUrl {
  return { ...(f.assunto ? { assunto: f.assunto } : {}), ...(f.pessoa ? { pessoa: f.pessoa } : {}) };
}

function onde(f: FiltrosDaAuditoria) {
  return {
    ...(f.assunto ? { OR: ASSUNTOS_DA_AUDITORIA[f.assunto].map((p) => ({ action: { startsWith: p } })) } : {}),
    ...(f.pessoa ? { actorName: f.pessoa } : {}),
  };
}

export type ItemDaAuditoria = { id: string; em: number; quem: string; acao: string; rotulo: string; alvo: string; detalhe: string; ip: string | null; antes: unknown; depois: unknown };

/** Uma página do registro, do mais novo para o mais antigo; `proximo` é o cursor da página seguinte. */
export async function listarAuditoria(f: FiltrosDaAuditoria, idioma: Idioma): Promise<{ itens: ItemDaAuditoria[]; proximo: string | null; pessoas: string[] }> {
  const [linhas, pessoas] = await Promise.all([
    db().auditLog.findMany({
      where: onde(f),
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: ITENS_POR_PAGINA + 1,
      ...(f.antes ? { cursor: { id: f.antes }, skip: 1 } : {}),
    }),
    db().auditLog.findMany({ distinct: ['actorName'], select: { actorName: true }, orderBy: { actorName: 'asc' }, take: 100 }),
  ]);
  const pagina = linhas.slice(0, ITENS_POR_PAGINA);
  return {
    itens: pagina.map((l) => ({ id: l.id, em: l.at.getTime(), quem: l.actorName, acao: l.action, rotulo: rotuloDaAcao(l.action, idioma), alvo: l.target, detalhe: l.detail, ip: l.ip, antes: l.before, depois: l.after })),
    proximo: linhas.length > ITENS_POR_PAGINA ? (pagina.at(-1)?.id ?? null) : null,
    pessoas: pessoas.map((p) => p.actorName),
  };
}

/** O registro com os filtros em CSV (até LIMITE_DO_CSV_DA_AUDITORIA linhas, as mais recentes). */
export async function auditoriaEmCsv(f: FiltrosDaAuditoria, idioma: Idioma): Promise<string> {
  const linhas = await db().auditLog.findMany({ where: onde(f), orderBy: [{ at: 'desc' }, { id: 'desc' }], take: LIMITE_DO_CSV_DA_AUDITORIA });
  const json = (v: unknown) => (v === null || v === undefined ? '' : JSON.stringify(v));
  return [
    Object.values(textosDasConfiguracoes[idioma].csv.colunas).join(','),
    ...linhas.map((l) => [l.at.toISOString(), l.actorName, l.action, rotuloDaAcao(l.action, idioma), l.target, l.detail, l.ip, json(l.before), json(l.after)].map(celulaCsv).join(',')),
  ].join('\n');
}
