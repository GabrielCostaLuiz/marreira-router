// Tarefas de fundo do servidor, no mesmo processo (um container só nesta fase). Começam no `instrumentation.ts`, uma
// vez por processo (o registro fica no globalThis: o Next pode carregar o módulo mais de uma vez). Cada tarefa roda
// com intervalo próprio, nunca duas execuções da mesma ao mesmo tempo, e erro vira linha de log, nunca queda.
import { logDaArea } from '@/lib/log';
import { lerCotas } from './cotas';
import { faxinaDoRegistro } from './faxina';
import { renovarTokens } from './renovacao';
import { sondarContas } from './sondagem';

const log = logDaArea('tarefas');

type Tarefa = { nome: string; intervaloMs: number; primeiraEmMs: number; rodar: () => Promise<unknown> };

export const TAREFAS: Tarefa[] = [
  { nome: 'faxina-do-registro', intervaloMs: 3_600_000, primeiraEmMs: 60_000, rodar: () => faxinaDoRegistro() },
  // A cada 5 min: cabe na menor antecedência dos executores (5 min), então nenhum token vence entre duas rodadas.
  { nome: 'renovacao-de-tokens', intervaloMs: 300_000, primeiraEmMs: 120_000, rodar: () => renovarTokens() },
  // A cada 10 min: a cota das contas em uso (a estratégia "Cliente de cota" e a Visão geral leem dela).
  { nome: 'leitura-de-cota', intervaloMs: 600_000, primeiraEmMs: 180_000, rodar: () => lerCotas() },
  // A cada minuto: a conta marcada é sondada logo que a espera vence, antes de uma requisição de cliente pagar a tentativa.
  { nome: 'sondagem-de-contas', intervaloMs: 60_000, primeiraEmMs: 90_000, rodar: () => sondarContas() },
];

const global = globalThis as typeof globalThis & { __mrTarefas?: boolean; __mrRelogiosDasTarefas?: Array<ReturnType<typeof setTimeout>>; __mrTarefasParadas?: boolean };

export function iniciarTarefas(): void {
  if (global.__mrTarefas) return;
  global.__mrTarefas = true;
  const relogios: Array<ReturnType<typeof setTimeout>> = (global.__mrRelogiosDasTarefas = []);
  for (const t of TAREFAS) {
    let rodando = false;
    const executar = async () => {
      if (rodando || global.__mrTarefasParadas) return;
      rodando = true;
      try {
        await t.rodar();
      } catch (erro) {
        log.error({ tarefa: t.nome, erro: (erro as Error).message }, 'tarefa de fundo falhou');
      } finally {
        rodando = false;
      }
    };
    relogios.push(setTimeout(executar, t.primeiraEmMs).unref(), setInterval(executar, t.intervaloMs).unref());
  }
  log.info({ tarefas: TAREFAS.map((t) => t.nome) }, 'tarefas de fundo iniciadas');
}

/**
 * Desligamento (deploy): nenhuma rodada nova começa; a que está no meio termina. No deploy sem queda o container novo já
 * está de pé e faria a mesma renovação de token: duas ao mesmo tempo com o mesmo refresh token deslogam a conta.
 */
export function pararTarefas(): void {
  global.__mrTarefasParadas = true;
  for (const r of global.__mrRelogiosDasTarefas ?? []) clearTimeout(r);
  global.__mrRelogiosDasTarefas = [];
}
