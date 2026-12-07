// Uso de tokens devolvido ao cliente SEM stream (vendor/patches/006), numa conta Antigravity pelo formato OpenAI: o caso
// do site Destack (visão, `stream: false`). Antes do patch o cliente recebia `prompt_tokens` = entrada + raciocínio + 2000
// de margem; agora recebe a entrada de verdade e o raciocínio como saída, igual ao que o registro guarda de entrada.
// A saída para o Google é de mentira (o executor resolve o DNS por conta própria), como em gemini-antigravity.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as chatCompletions } from '@/app/api/v1/chat/completions/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { esquecerChaves } from './chave';
import { esquecerCredencial } from './credenciais';
import { zerarLimitador } from './limitador';
import { descarregarRegistros } from './registro';

/** O que o Google contou (`usageMetadata`): entrada, resposta e raciocínio separados. */
const USO = { promptTokenCount: 2366, candidatesTokenCount: 52, thoughtsTokenCount: 690, totalTokenCount: 3108 };

const google = vi.hoisted(() => ({ urls: [] as string[] }));

vi.mock('open-sse/utils/proxyFetch.js', async (original) => {
  const real = await original<{ proxyAwareFetch: (url: string, opcoes?: RequestInit, proxy?: unknown) => Promise<Response> }>();
  return {
    ...real,
    proxyAwareFetch: async (url: string, opcoes?: RequestInit, proxy?: unknown) => {
      const { hostname } = new URL(url);
      if (hostname === '127.0.0.1') return real.proxyAwareFetch(url, opcoes, proxy);
      if (!hostname.endsWith('cloudcode-pa.googleapis.com')) throw new Error(`o teste tentou sair da máquina: ${hostname}`);
      google.urls.push(url);
      const corpo = {
        response: {
          candidates: [{ content: { role: 'model', parts: [{ text: 'pensando', thought: true }, { text: '{"approved":true}' }] }, finishReason: 'STOP' }],
          usageMetadata: USO,
          modelVersion: 'falso',
          responseId: 'r1',
        },
        traceId: 't1',
      };
      return new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json' } });
    },
  };
});

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const MODELO = 'gemini-4-neon-high';
let chave = '';

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({ data: { id: 'ag', upstreamId: 'antigravity', name: 'Antigravity', kind: 'oauth', strategy: 'priority', models: [MODELO] } });
  const credencial = { accessToken: 'token-falso', refreshToken: 'renovacao-falsa', expiresAt: new Date(Date.now() + 3_600_000).toISOString(), projectId: 'projeto-falso' };
  const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-ag', credencial);
  await db().account.create({ data: { id: 'conta-ag', providerId: 'ag', alias: 'boa', label: 'boa', priority: 1, credentials: Uint8Array.from(dados), dataKeyId } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: {
      name: 'teste',
      prefix: gerada.prefixo,
      last4: gerada.ultimos4,
      hash: cofre().hashDaChaveDeApi(gerada.valor),
      scope: { providers: { ag: { mode: 'all' } } },
      models: { mode: 'all' },
      limits: {},
      security: {},
    },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  estadoVivo().esquecer('conta-ag');
  google.urls.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$disconnect();
});

describe('uso devolvido sem stream (patch 006)', () => {
  it('Antigravity no formato OpenAI: entrada real, raciocínio na saída e sem a margem de 2000', async () => {
    const resposta = await chatCompletions(
      new Request('http://127.0.0.1:20140/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: `ag/${MODELO}`, stream: false, messages: [{ role: 'user', content: 'Analise a foto.' }] }),
      }),
    );
    expect(resposta.status).toBe(200);
    const corpo = (await resposta.json()) as { usage?: Record<string, unknown> };
    // Foi pelo caminho SEM stream do Antigravity (generateContent, não streamGenerateContent).
    expect(google.urls.some((url) => url.includes(':generateContent'))).toBe(true);
    expect(corpo.usage).toMatchObject({
      prompt_tokens: USO.promptTokenCount,
      completion_tokens: USO.candidatesTokenCount + USO.thoughtsTokenCount,
      total_tokens: USO.totalTokenCount,
      completion_tokens_details: { reasoning_tokens: USO.thoughtsTokenCount },
    });

    // O registro do roteador continua com a entrada que o Google contou (o mesmo número que o cliente vê agora).
    await descarregarRegistros();
    const registro = await db().requestLog.findFirst({ orderBy: { at: 'desc' } });
    expect(registro?.inputTokens).toBe(USO.promptTokenCount);
  });
});
