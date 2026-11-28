// As 8 estratégias de escolha de conta: cada uma ORDENA as candidatas de um alvo e explica a posição (o "motivo" do
// rastro). O executor tenta na ordem. Aleatório e contador do rodízio são injetados: o motor continua puro e os
// testes, determinísticos. Descrições de cada uma: `MR.reg.strategies` do protótipo.
import type { Estrategia } from './esquemas';
import type { Conta, Estatistica, Modelo, Provedor } from './tipos';

export type Entrada = { conta: Conta; provedor: Provedor; estatistica: Estatistica | undefined; custoZero: boolean };
export type Ordenada = Entrada & { motivo: string };

type Contexto = {
  aleatorio: () => number;
  /** Quantas vezes este alvo já escolheu (rodízio). */
  vezDoRodizio: number;
  modelo: Modelo | undefined;
  agora: number;
};

const porPrioridade = (a: Entrada, b: Entrada) => a.conta.prioridade - b.conta.prioridade || a.conta.alias.localeCompare(b.conta.alias);

/** Pressão de cota: o maior uso entre as janelas da conta (0 quando o provedor não informa). */
/** A partir daqui a conta aparece como "Cota alta" (só aviso: continua servindo, a estratégia de cota a deixa por último). */
export const COTA_ALTA_PCT = 90;

export function pressao(conta: Conta): number {
  return conta.cotas.length ? Math.max(...conta.cotas.map((c) => c.usadoPct)) : 0;
}

/** Janela que renova primeiro entre as mais pressionadas. */
function proximaRenovacao(conta: Conta): number | null {
  const comRenovacao = conta.cotas.filter((c) => c.renovaEm !== null).sort((a, b) => b.usadoPct - a.usadoPct);
  return comRenovacao[0]?.renovaEm ?? null;
}

function embaralhar<T>(itens: T[], aleatorio: () => number): T[] {
  const saida = [...itens];
  for (let i = saida.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    [saida[i], saida[j]] = [saida[j] as T, saida[i] as T];
  }
  return saida;
}

const fmtPct = (n: number) => `${Math.round(n)}%`;
const fmtTokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n));

export function ordenar(entradas: Entrada[], estrategia: Estrategia, ctx: Contexto): Ordenada[] {
  const com = (e: Entrada, motivo: string): Ordenada => ({ ...e, motivo });
  switch (estrategia) {
    case 'quota': {
      const HORAS = 3_600_000;
      const nota = (e: Entrada) => {
        const renova = proximaRenovacao(e.conta);
        // Até 10 pontos para a conta cuja janela renova mais cedo: gastar agora o que vai voltar logo.
        const bonus = renova === null ? 0 : Math.max(0, 10 - (renova - ctx.agora) / HORAS);
        return 100 - pressao(e.conta) + bonus;
      };
      return [...entradas]
        .sort((a, b) => nota(b) - nota(a) || porPrioridade(a, b))
        .map((e) => com(e, e.conta.cotas.length ? `folga de ${fmtPct(100 - pressao(e.conta))} na cota` : 'sem cota informada pelo provedor'));
    }
    case 'priority':
      return [...entradas].sort(porPrioridade).map((e) => com(e, `prioridade ${e.conta.prioridade}`));
    case 'round-robin': {
      const base = [...entradas].sort(porPrioridade);
      const deslocamento = base.length ? ctx.vezDoRodizio % base.length : 0;
      return [...base.slice(deslocamento), ...base.slice(0, deslocamento)].map((e, i) => com(e, i === 0 ? 'vez dela no rodízio' : 'próxima no rodízio'));
    }
    case 'weighted': {
      // Sorteio ponderado sem reposição: a primeira sai com probabilidade proporcional ao peso.
      const restantes = [...entradas].sort(porPrioridade);
      const saida: Ordenada[] = [];
      while (restantes.length) {
        const total = restantes.reduce((s, e) => s + Math.max(0, e.conta.peso), 0);
        let alvo = ctx.aleatorio() * total;
        let indice = restantes.findIndex((e) => (alvo -= Math.max(0, e.conta.peso)) < 0);
        if (indice < 0 || total === 0) indice = 0;
        const [escolhida] = restantes.splice(indice, 1);
        if (escolhida) saida.push(com(escolhida, `peso ${escolhida.conta.peso}`));
      }
      return saida;
    }
    case 'least-used': {
      const tokens = (e: Entrada) => e.estatistica?.tokens5h ?? 0;
      return [...entradas].sort((a, b) => tokens(a) - tokens(b) || porPrioridade(a, b)).map((e) => com(e, `${fmtTokens(tokens(e))} tokens nas últimas 5 h`));
    }
    case 'latency': {
      // Power of two choices: sorteia duas e fica com a de menor p95; as demais seguem por p95. Conta SEM medida vale 0
      // (otimista): é chamada para ganhar a medida. Valendo infinito, perdia todo sorteio e nunca era medida (num pool
      // de duas, a segunda não recebia tráfego enquanto a primeira respondesse).
      const p95 = (e: Entrada) => e.estatistica?.p95Ms ?? 0;
      const motivo = (e: Entrada) => (e.estatistica?.p95Ms == null ? 'latência ainda sem medida: entra para ser medida' : `p95 de ${Math.round(e.estatistica.p95Ms)} ms`);
      if (entradas.length < 2) return entradas.map((e) => com(e, motivo(e)));
      const [a, b] = embaralhar(entradas, ctx.aleatorio);
      const vencedora = p95(a as Entrada) <= p95(b as Entrada) ? (a as Entrada) : (b as Entrada);
      const resto = entradas.filter((e) => e !== vencedora).sort((x, y) => p95(x) - p95(y) || porPrioridade(x, y));
      return [com(vencedora, `${motivo(vencedora)} (melhor de duas sorteadas)`), ...resto.map((e) => com(e, motivo(e)))];
    }
    case 'cost': {
      const preco = ctx.modelo ? ctx.modelo.precoEntrada + ctx.modelo.precoSaida : 0;
      const custo = (e: Entrada) => (e.custoZero ? 0 : preco || Number.MAX_SAFE_INTEGER);
      return [...entradas]
        .sort((a, b) => custo(a) - custo(b) || porPrioridade(a, b))
        .map((e) => com(e, e.custoZero ? 'sem custo por uso' : preco ? `US$ ${preco.toFixed(2)} por milhão (entrada + saída)` : 'cobrado por uso'));
    }
    case 'random':
      return embaralhar(entradas, ctx.aleatorio).map((e) => com(e, 'sorteio'));
  }
}
