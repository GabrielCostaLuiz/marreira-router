// Busca na web como serviço de mídia (`/v1/search`): quem faz, e o despacho de ponta a ponta para os dois jeitos do motor
// (API própria do GLM, conversa com busca do Perplexity), com resposta de mentira: nenhuma chamada real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chamarMidia, serveOServico, servicosDoProvedor } from './midia';

// `fetchPublic` resolve o nome no DNS antes de chamar; aqui ele só repassa ao `fetch` trocado.
vi.mock('@/shared/utils/ssrfGuard.js', async (original) => ({
  ...(await original<object>()),
  fetchPublic: (url: string, init?: RequestInit) => fetch(url, init),
}));

type Chamada = { url: string; autorizacao: string | null; corpo: unknown };
let chamadas: Chamada[] = [];

async function provedoresDeMentira(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(entrada instanceof Request ? entrada.url : entrada);
  chamadas.push({ url, autorizacao: new Headers(init?.headers).get('authorization'), corpo: init?.body });
  if (url.includes('api.z.ai/api/mcp/web_search_prime')) {
    const resultados = [{ title: 'Marreira Router', link: 'https://exemplo.com/mr', content: 'Roteador de IA.', publish_date: '2026-12-01' }];
    return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify({ results: resultados }) }] } });
  }
  if (url.includes('perplexity.ai')) {
    return Response.json({ choices: [{ message: { content: 'Resposta com fontes.' } }], citations: ['https://exemplo.com/a', 'https://exemplo.com/b'], usage: { total_tokens: 42 } });
  }
  return Response.json({ error: 'rota desconhecida' }, { status: 404 });
}

beforeEach(() => {
  chamadas = [];
  vi.stubGlobal('fetch', provedoresDeMentira);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('quem faz busca', () => {
  it('os conferidos fazem, os outros não (o Codex fica de fora: o motor não o declara)', () => {
    for (const id of ['glm', 'gemini', 'antigravity', 'perplexity', 'xai']) expect(serveOServico(id, 'busca'), id).toBe(true);
    for (const id of ['codex', 'openai', 'kimi', 'minimax', 'openrouter', 'deepseek', 'elevenlabs']) expect(serveOServico(id, 'busca'), id).toBe(false);
  });

  it('a lista de serviços do provedor para o painel', () => {
    expect(servicosDoProvedor('glm')).toEqual(['busca']);
    expect(servicosDoProvedor('gemini')).toEqual(expect.arrayContaining(['embeddings', 'imagem', 'busca']));
    expect(servicosDoProvedor('deepseek')).toEqual([]);
  });
});

describe('despacho da busca', () => {
  const credenciais = { apiKey: 'chave-da-conta' };

  it('GLM (API própria): chama o MCP do Z.ai com a chave da conta e devolve os resultados normalizados', async () => {
    const r = await chamarMidia({ servico: 'busca', upstreamId: 'glm', modelo: 'search', corpo: { model: 'glm/search', query: 'marreira router', max_results: 3 }, credenciais, aoRenovar: () => undefined });
    expect(r.success).toBe(true);
    const corpo = (await r.response?.json()) as { results: Array<{ title: string; url: string; snippet: string; position: number }> };
    expect(corpo.results[0]).toMatchObject({ title: 'Marreira Router', url: 'https://exemplo.com/mr', snippet: 'Roteador de IA.', position: 1 });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.url).toContain('api.z.ai/api/mcp/web_search_prime');
    expect(chamadas[0]?.autorizacao).toBe('Bearer chave-da-conta');
    // O `model` do cliente só escolheu a conta: não vai para o provedor.
    expect(JSON.stringify(JSON.parse(String(chamadas[0]?.corpo)))).not.toContain('glm/search');
  });

  it('Perplexity (conversa com busca embutida): as citações viram resultados', async () => {
    const r = await chamarMidia({ servico: 'busca', upstreamId: 'perplexity', modelo: 'search', corpo: { query: 'marreira router' }, credenciais, aoRenovar: () => undefined });
    expect(r.success).toBe(true);
    const corpo = (await r.response?.json()) as { results: Array<{ url: string }> };
    expect(corpo.results.map((x) => x.url)).toEqual(expect.arrayContaining(['https://exemplo.com/a', 'https://exemplo.com/b']));
    expect(chamadas[0]?.autorizacao).toBe('Bearer chave-da-conta');
  });

  it('consulta vazia: 400 do motor, sem chamar o provedor', async () => {
    const r = await chamarMidia({ servico: 'busca', upstreamId: 'glm', modelo: 'search', corpo: { query: '   ' }, credenciais, aoRenovar: () => undefined });
    expect(r).toMatchObject({ success: false, status: 400 });
    expect(chamadas).toHaveLength(0);
  });

  it('provedor que não faz busca: 400, sem chamar ninguém', async () => {
    const r = await chamarMidia({ servico: 'busca', upstreamId: 'deepseek', modelo: 'search', corpo: { query: 'x' }, credenciais, aoRenovar: () => undefined });
    expect(r).toMatchObject({ success: false, status: 400 });
    expect(chamadas).toHaveLength(0);
  });
});
