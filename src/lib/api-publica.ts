// O que a API pública do roteador atende de verdade: rotas, sintaxe de escolha de conta e cabeçalhos X-MR-*. Fonte
// única da tela de Endpoint; o teste `api-publica.test.ts` confere que cada rota listada existe em `src/app/api` e que
// cada cabeçalho de pedido é lido pelo proxy (lista que promete o que não existe é pior que lista nenhuma). Aqui mora a
// ESTRUTURA; o que se diz de cada item é dicionário (`src/i18n/pt/api.ts`), pela mesma chave: rota nova sem texto nos
// dois idiomas não compila.
import { textosDaApi } from '@/i18n/api';
import type { Idioma } from '@/i18n/idioma';
import type { TextosDaApi } from '@/i18n/pt/api';

/**
 * Os endpoints que passam pelo roteador: o valor que fica no registro e que a condição "endpoint" das regras compara.
 * Fonte única do tipo `EndpointDoProxy` do executor e da lista do editor de Regras.
 */
export const ENDPOINTS_ROTEADOS = [
  '/v1/chat/completions',
  '/v1/messages',
  '/v1/responses',
  '/v1/responses/compact',
  '/v1/embeddings',
  '/v1/images/generations',
  '/v1/audio/speech',
  '/v1/audio/transcriptions',
  '/v1/search',
  '/v1/videos/generations',
  '/v1beta/models:generateContent',
  '/v1/elevenlabs',
] as const;

/** `todos`: a rota aceita qualquer método (a passagem nativa repassa o que o cliente mandar). */
type Estrutura = { metodo: 'GET' | 'POST' | 'todos'; caminho: string; arquivo: string };

/** `{modelo}`, `{caminho}` e `{id}` são lacunas: o nome que aparece entre chaves é do dicionário (`lacunas`). */
const ROTAS: Record<keyof TextosDaApi['rotas'], Estrutura> = {
  chat: { metodo: 'POST', caminho: '/v1/chat/completions', arquivo: 'v1/chat/completions' },
  responses: { metodo: 'POST', caminho: '/v1/responses', arquivo: 'v1/responses' },
  messages: { metodo: 'POST', caminho: '/v1/messages', arquivo: 'v1/messages' },
  contarTokens: { metodo: 'POST', caminho: '/v1/messages/count_tokens', arquivo: 'v1/messages/count_tokens' },
  embeddings: { metodo: 'POST', caminho: '/v1/embeddings', arquivo: 'v1/embeddings' },
  imagens: { metodo: 'POST', caminho: '/v1/images/generations', arquivo: 'v1/images/generations' },
  fala: { metodo: 'POST', caminho: '/v1/audio/speech', arquivo: 'v1/audio/speech' },
  transcricao: { metodo: 'POST', caminho: '/v1/audio/transcriptions', arquivo: 'v1/audio/transcriptions' },
  busca: { metodo: 'POST', caminho: '/v1/search', arquivo: 'v1/search' },
  video: { metodo: 'POST', caminho: '/v1/videos/generations', arquivo: 'v1/videos/generations' },
  videoStatus: { metodo: 'GET', caminho: '/v1/videos/{id}', arquivo: 'v1/videos/[id]' },
  videoArquivo: { metodo: 'GET', caminho: '/v1/videos/{id}/content', arquivo: 'v1/videos/[id]/content' },
  gemini: { metodo: 'POST', caminho: '/v1beta/models/{modelo}:generateContent', arquivo: 'v1beta/models/[...caminho]' },
  elevenlabs: { metodo: 'todos', caminho: '/v1/elevenlabs/{caminho}', arquivo: 'v1/elevenlabs/[...caminho]' },
  modelos: { metodo: 'GET', caminho: '/v1/models', arquivo: 'v1/models' },
  saude: { metodo: 'GET', caminho: '/api/health', arquivo: 'health' },
};

const SENTIDO_DO_CABECALHO: Record<keyof TextosDaApi['cabecalhos'], 'pedido' | 'resposta'> = {
  'X-MR-Accounts': 'pedido',
  'X-MR-Exclude': 'pedido',
  'X-MR-Strategy': 'pedido',
  'X-MR-Session': 'pedido',
  'X-MR-Compress': 'pedido',
  'X-MR-Dry-Run': 'pedido',
  'X-MR-Explain': 'pedido',
  'X-MR-Request-Id': 'resposta',
  'X-MR-Served': 'resposta',
  'X-MR-Route': 'resposta',
  'X-MR-Attempts': 'resposta',
  'X-MR-Schema': 'resposta',
};

export type RotaDaApi = { metodo: string; caminho: string; formato: string; nota: string; arquivo: string };

/** As rotas que a API atende, com o texto num idioma. */
export function rotasDaApi(idioma: Idioma): RotaDaApi[] {
  const t = textosDaApi[idioma];
  return (Object.keys(ROTAS) as Array<keyof typeof ROTAS>).map((id) => {
    const { metodo, caminho, arquivo } = ROTAS[id];
    return { metodo: metodo === 'todos' ? t.todosOsMetodos : metodo, caminho: caminho.replace('{modelo}', `{${t.lacunas.modelo}}`).replace('{caminho}', `{${t.lacunas.caminho}}`).replace('{id}', `{${t.lacunas.id}}`), ...t.rotas[id], arquivo };
  });
}

/** A sintaxe de escolha de conta no campo `model`, com o texto num idioma. */
export const sintaxeDoSeletor = (idioma: Idioma): Array<{ exemplo: string; efeito: string }> => Object.values(textosDaApi[idioma].seletor);

/** `sentido` é o código (o que a tela e o teste comparam); o nome dele está em `sentidoTexto`. */
export type CabecalhoDaApi = { nome: string; sentido: 'pedido' | 'resposta'; sentidoTexto: string; exemplo: string; efeito: string };

/** Os cabeçalhos X-MR-* que o roteador lê e devolve, com o texto num idioma. */
export function cabecalhosDaApi(idioma: Idioma): CabecalhoDaApi[] {
  const t = textosDaApi[idioma];
  return (Object.keys(SENTIDO_DO_CABECALHO) as Array<keyof typeof SENTIDO_DO_CABECALHO>).map((nome) => {
    const sentido = SENTIDO_DO_CABECALHO[nome];
    return { nome, sentido, sentidoTexto: t.sentido[sentido], ...t.cabecalhos[nome] };
  });
}
