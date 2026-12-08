// Visão geral: os números do período (1 h até "tudo") com a série de cada leitura, o que pede atenção agora, as cotas que
// acabam primeiro, quanto o roteador poupou e os últimos pedidos. Os números do período vêm de `estatisticas.ts` (a leitura
// única, do registro ou do resumo diário conforme o período); o resto, do estado vivo das contas. Nada estimado por proporção.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { formatoDe } from '@/lib/formato';
import type { Periodo } from '@/lib/periodos';
import { rotulosDe } from '@/lib/rotulos';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { obterFoto } from '@/server/foto';
import { listarChaves } from './chaves';
import { estatisticas } from './estatisticas';
import { filtrosDaUrl, listarRequisicoes } from './requisicoes';

export type Atencao = { lamp: 'stop' | 'hold' | 'caution' | 'info'; titulo: string; texto: string; href: string; acao: string };

export async function resumoDaVisaoGeral(periodo: Periodo, agora = Date.now()) {
  const idioma = await idiomaDoPedido();
  const t = textosDoPainel[idioma].atencao;
  const { daqui, dinheiro, pct } = formatoDe(idioma);
  const { janelaDeCota } = rotulosDe(idioma);
  const [est, contas, foto, chaves, recentes] = await Promise.all([
    estatisticas(periodo, { tipo: 'tudo' }, { agora }),
    db().account.findMany({ include: { quotas: true, provider: { select: { name: true } } } }),
    obterFoto(),
    listarChaves(agora),
    listarRequisicoes(filtrosDaUrl({})),
  ]);
  const vivo = estadoVivo().sobrepor(foto.foto, agora);
  const viva = new Map(vivo.contas.map((c) => [c.id, c]));
  // Estado de cada conta, com o estado vivo do proxy por cima.
  const estados = contas.map((a) => {
    const v = viva.get(a.id);
    const maxCota = a.quotas.reduce<{ rotulo: string; usadoPct: number; renovaEm: number | null } | null>(
      (m, q) => (!m || q.usedPct > m.usadoPct ? { rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt?.getTime() ?? null } : m),
      null,
    );
    return {
      id: a.id,
      ref: `${a.providerId}@${a.alias}`,
      provedorId: a.providerId,
      provedorNome: a.provider.name,
      plano: a.plan,
      status: v?.status ?? a.status,
      circuito: v?.circuito ?? a.circuit,
      cooldownAte: v ? v.cooldownAte : (a.cooldownUntil?.getTime() ?? null),
      esperasPorModelo: v?.esperasPorModelo ?? {},
      erro: v ? v.ultimoErro : a.lastError,
      tokenExpiraEm: a.tokenExpiresAt?.getTime() ?? null,
      cota: maxCota,
    };
  });
  const contagem = { ok: 0, warn: 0, cooldown: 0, error: 0, paused: 0 } as Record<string, number>;
  for (const e of estados) contagem[e.status] = (contagem[e.status] ?? 0) + 1;

  const atencao: Atencao[] = [];
  for (const e of estados) {
    const href = `/provedores/${e.provedorId}`;
    if (e.status === 'error') atencao.push({ lamp: 'stop', titulo: t.foraDaRota(e.ref), texto: e.erro ?? t.foraDaRotaTexto, href, acao: t.verConta });
    else if (e.status === 'cooldown') atencao.push({ lamp: 'hold', titulo: t.emEspera(e.ref), texto: t.emEsperaTexto(e.cooldownAte ? daqui(e.cooldownAte, agora) : null), href, acao: t.verConta });
    else if (e.status !== 'paused' && Object.keys(e.esperasPorModelo).length) {
      const [modelo, espera] = Object.entries(e.esperasPorModelo).sort((x, y) => x[1].ate - y[1].ate)[0]!;
      const n = Object.keys(e.esperasPorModelo).length;
      atencao.push({ lamp: 'hold', titulo: t.modelosEmEspera(e.ref, modelo, n), texto: t.modelosEmEsperaTexto(modelo, daqui(espera.ate, agora)), href, acao: t.verConta });
    } else if (e.status !== 'paused' && e.circuito === 'open') atencao.push({ lamp: 'stop', titulo: t.circuitoAberto(e.ref), texto: t.circuitoAbertoTexto, href, acao: t.verConta });
    else if (e.status !== 'paused' && e.cota && e.cota.usadoPct >= 85) {
      atencao.push({ lamp: 'caution', titulo: t.cota(e.ref, pct(e.cota.usadoPct)), texto: t.cotaTexto(janelaDeCota(e.cota.rotulo), e.cota.renovaEm ? daqui(e.cota.renovaEm, agora) : null), href, acao: t.verConta });
    }
    if (e.tokenExpiraEm && e.tokenExpiraEm > agora && e.tokenExpiraEm - agora < 3 * 86_400_000) {
      atencao.push({ lamp: 'caution', titulo: t.token(e.ref, daqui(e.tokenExpiraEm, agora)), texto: t.tokenTexto, href, acao: t.verConta });
    }
  }
  for (const k of chaves) {
    const teto = k.limites.budgetMonthUsd;
    if (k.status !== 'active' || !teto || k.gastoNoMesUsd / teto <= 0.5) continue;
    atencao.push({
      lamp: 'info',
      titulo: t.orcamento(k.nome, pct((k.gastoNoMesUsd / teto) * 100)),
      texto: `${t.orcamentoTexto(dinheiro(k.gastoNoMesUsd), dinheiro(teto))} ${k.limites.onBudget === 'downgrade' ? t.aoAtingirRebaixa : t.aoAtingirBloqueia}`,
      href: `/chaves/${k.id}`,
      acao: t.verChave,
    });
  }

  const ordem = ['stop', 'hold', 'caution', 'info'];
  atencao.sort((a, b) => ordem.indexOf(a.lamp) - ordem.indexOf(b.lamp));

  const equivDe = (tipos: string[]) => est.porTipo.filter((x) => tipos.includes(x.tipo)).reduce((soma, x) => soma + x.equivalente, 0);

  return {
    periodo,
    /** O resultado inteiro de `estatisticas()`: as leituras compartilhadas (`LeiturasDoPeriodo`) leem dele. */
    estatisticas: est,
    fuso: est.fuso,
    inicioMs: est.inicioMs,
    passoMs: est.passoMs,
    granularidade: est.granularidade,
    total: est.total,
    totalAnterior: est.totalAnterior,
    sucesso: est.sucesso,
    bloqueadas: est.bloqueadas,
    desvios: est.desvios,
    p95: est.p95,
    /** O p95 dos períodos longos sai de faixas de latência: aproximado. */
    p95Aproximado: est.p95Aproximado,
    primeiroToken: est.primeiroToken,
    /** Mediana no registro; média no resumo diário (ele não guarda a mediana). */
    primeiroTokenTipo: est.primeiroTokenTipo,
    /** Dia em que o registro detalhado começa, quando o período começa antes dele (sucesso e latência contam dali). */
    exatoDesde: est.exatoDesde,
    semDetalhe: est.semDetalhe,
    tokens: est.tokens,
    cachePct: est.entrada ? (est.cache / est.entrada) * 100 : null,
    cacheGravadoPct: est.entrada ? (est.gravado / est.entrada) * 100 : null,
    /** Entrada que o compressor tirou (`aplicar`) e a que tiraria (`observar`, só no registro detalhado), em tokens e US$. */
    compressor: est.compressor,
    custo: est.custo,
    equivalente: est.equivalente,
    economia: [
      { fonte: 'assinatura' as const, valor: equivDe(['oauth']) },
      { fonte: 'gratis' as const, valor: equivDe(['free']) },
      { fonte: 'local' as const, valor: equivDe(['local']) },
    ],
    series: est.series,
    contas: { total: estados.length, contagem },
    atencao,
    cotas: estados
      .filter((e) => e.cota && e.status !== 'paused')
      .sort((a, b) => b.cota!.usadoPct - a.cota!.usadoPct)
      .slice(0, 6),
    recentes: recentes.requisicoes.slice(0, 8),
  };
}

export type ResumoDaVisaoGeral = Awaited<ReturnType<typeof resumoDaVisaoGeral>>;
