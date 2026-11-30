// Adaptador de `@/lib/usageDb.js`, que o motor do 9router importa para registrar uso e detalhes de cada chamada.
// No 9router isso grava no SQLite dele; aqui só entrega à tentativa em andamento (ver `../contexto.ts`). Quem grava no
// banco é o executor do proxy, que já sabe chave, conta, estágio e rastro.
//
// O detalhe do 9router traz o corpo do pedido e da resposta: é DESCARTADO aqui de propósito (por padrão o Gabriel Router
// Router guarda só metadados, nunca o conteúdo das conversas).
import { lerUso, tentativaAtual } from '../contexto';

type Registro = Record<string, unknown>;

export function trackPendingRequest(): void {
  // O 9router mantém um contador de requisições em andamento para o painel dele; o nosso vem do executor.
}

export async function appendRequestLog(): Promise<void> {
  // Linha de log do painel do 9router. O nosso log de requisições é o do executor.
}

export async function saveRequestUsage(registro: Registro): Promise<void> {
  const tentativa = tentativaAtual();
  tentativa?.aoUsar?.(lerUso(registro.tokens as Registro | undefined));
}

export async function saveRequestDetail(detalhe: Registro): Promise<void> {
  const tentativa = tentativaAtual();
  if (!tentativa?.aoDetalhar) return;
  const latencia = (detalhe.latency ?? {}) as Registro;
  tentativa.aoDetalhar({
    status: String(detalhe.status ?? 'success'),
    latenciaMs: { primeiroToken: Number(latencia.ttft) || 0, total: Number(latencia.total) || 0 },
  });
}
