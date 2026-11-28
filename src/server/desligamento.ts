// Desligamento do processo (SIGTERM do `docker stop` num deploy, Ctrl+C no dev). O Next para de aceitar conexão e espera
// as respostas em curso (até o `stop_grace_period` do compose) e então chama `process.exit`. Aqui, na hora do sinal:
// as tarefas de fundo param (o container novo faria a mesma renovação de token), o registro e o estado das contas
// passam a gravar sem esperar o lote, e a saída do processo espera a última gravação (até 5 s). Sem isso, o último
// segundo de requisições (uso, custo, orçamento da chave) e a espera das contas sumiam a cada deploy.
import { logDaArea } from '@/lib/log';
import { estadoVivo } from '@/server/estado';
import { descarregarRegistros, gravarRegistroNaHora } from '@/server/proxy/registro';
import { pararTarefas } from '@/server/tarefas';

const log = logDaArea('desligamento');
const ESPERA_MAXIMA_MS = 5_000;

export function descarregarTudo(): Promise<unknown> {
  return Promise.all([descarregarRegistros(), estadoVivo().descarregar()]);
}

export function aoDesligar(sinal: string): void {
  log.info({ sinal }, 'desligando: tarefas paradas, registro e estado gravam na hora');
  pararTarefas();
  gravarRegistroNaHora();
  estadoVivo().gravarNaHora = true;
  void descarregarTudo();
  const sair = process.exit.bind(process);
  // O Next sai com `process.exit` quando a última resposta termina: a gravação dela ainda está a caminho.
  process.exit = ((codigo?: number | string | null) => {
    void Promise.race([descarregarTudo(), new Promise((r) => setTimeout(r, ESPERA_MAXIMA_MS))]).finally(() => sair(codigo));
  }) as typeof process.exit;
}

const global = globalThis as typeof globalThis & { __mrDesligamento?: boolean };

export function prepararDesligamento(): void {
  if (global.__mrDesligamento) return;
  global.__mrDesligamento = true;
  process.once('SIGTERM', () => aoDesligar('SIGTERM'));
  process.once('SIGINT', () => aoDesligar('SIGINT'));
}
