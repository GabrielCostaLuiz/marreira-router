// Contexto de UMA tentativa (uma chamada ao provedor por uma conta). O executor do proxy roda `handleChatCore` dentro
// de `comTentativa(...)`; os adaptadores que o motor do 9router chama (`usageDb`) descobrem a qual tentativa pertence
// o uso de tokens pelo AsyncLocalStorage, sem precisar mexer no código copiado. Inclusive no fim de um stream, que
// acontece depois de a rota já ter devolvido a resposta: o contexto viaja com os callbacks criados dentro dele.
import { AsyncLocalStorage } from 'node:async_hooks';

/** Uso de tokens já normalizado pelo motor (`canonicalizeUsage`: `prompt_tokens` inclui o que veio do cache). */
export type UsoDeTokens = {
  entrada: number;
  saida: number;
  cache: number;
  criacaoDeCache: number;
  raciocinio: number;
  /** O upstream não relatou uso e o motor estimou (caracteres ÷ 4, com a margem de 2000 do 9router). */
  estimado: boolean;
};

/** Metadados de uma tentativa que o motor relata ao terminar (nunca o conteúdo do pedido ou da resposta). */
export type DetalheDaTentativa = {
  status: string;
  latenciaMs: { primeiroToken: number; total: number };
};

export type ContextoDaTentativa = {
  id: string;
  aoUsar?: (uso: UsoDeTokens) => void;
  aoDetalhar?: (detalhe: DetalheDaTentativa) => void;
};

const armazenamento = new AsyncLocalStorage<ContextoDaTentativa>();

export function comTentativa<T>(contexto: ContextoDaTentativa, fn: () => Promise<T>): Promise<T> {
  return armazenamento.run(contexto, fn);
}

export function tentativaAtual(): ContextoDaTentativa | undefined {
  return armazenamento.getStore();
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Lê o objeto de tokens do motor (formato canônico OpenAI-like, com variações Anthropic) no nosso formato. */
export function lerUso(tokens: Record<string, unknown> | null | undefined): UsoDeTokens {
  const t = tokens ?? {};
  const detalhes = (t.prompt_tokens_details ?? {}) as Record<string, unknown>;
  const detalhesSaida = (t.completion_tokens_details ?? {}) as Record<string, unknown>;
  return {
    entrada: numero(t.prompt_tokens ?? t.input_tokens),
    saida: numero(t.completion_tokens ?? t.output_tokens),
    cache: numero(t.cached_tokens ?? detalhes.cached_tokens ?? t.cache_read_input_tokens),
    criacaoDeCache: numero(t.cache_creation_input_tokens ?? detalhes.cache_creation_tokens),
    raciocinio: numero(t.reasoning_tokens ?? detalhesSaida.reasoning_tokens),
    estimado: t.estimated === true,
  };
}
