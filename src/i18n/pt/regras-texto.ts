// Como uma regra do motor se lê: o nome de cada campo, operador e ação, e o valor formatado (`src/lib/regras-texto.ts`).
// As chaves vêm da forma da regra (`src/engine/regras.ts`).
import type { Acao, Condicao } from '@/engine/regras';

export const regrasTexto = {
  campos: {
    client: 'Cliente (User-Agent)',
    model: 'Modelo pedido',
    endpoint: 'Formato (rota)',
    input_tokens: 'Tokens de entrada',
    has_images: 'Tem imagem',
    has_audio: 'Tem áudio',
    has_video: 'Tem vídeo',
    has_file: 'Tem arquivo',
    time: 'Horário',
    key: 'Chave',
    key_budget: 'Orçamento do mês usado',
  } satisfies Record<Condicao['campo'], string>,

  operadores: {
    contains: 'contém',
    matches: 'casa com (curinga *)',
    eq: 'é',
    gt: 'maior que',
    lt: 'menor que',
    is: 'é',
    between: 'entre',
    in: 'é uma de',
  },

  acoes: { route: 'Trocar a rota para', filter: 'Exigir das candidatas', prefer: 'Preferir as contas' } satisfies Record<Acao['tipo'], string>,

  capacidades: { tools: 'ferramentas', vision: 'visão', reasoning: 'raciocínio' },
  /** A semana começa no domingo (o `getDay` do JavaScript, que é como a regra guarda). */
  dias: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],

  sim: 'sim',
  nao: 'não',
  chaveRemovida: 'chave removida',
  contextoDoPedido: 'contexto que caiba o pedido',
  contextoMinimo: (tokens: string) => `contexto ≥ ${tokens}`,
  /** Junta as exigências de uma ação "Exigir": "visão e contexto que caiba o pedido". */
  juntar: (partes: string[]) => partes.join(' e '),
  nada: 'nada',
};

export type TextosDaRegra = typeof regrasTexto;
