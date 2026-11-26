// Demonstração para conferir as telas do painel: popula o banco de TESTE com provedores, contas, cotas, pools, combos,
// modelos e chaves, e passa ~40 requisições pelo PROXY DE VERDADE contra o provedor falso local (o mesmo dos testes).
// Rastro, tentativas, uso, custo, espera e circuito aberto saem do código real, não de dado inventado.
//
// Os provedores têm nomes reais (Claude Code, Codex…) mas apontam para o provedor falso: NADA sai desta máquina.
// Por isso o script se recusa a rodar fora de um banco local cujo nome contenha "teste".
//
//   pnpm demo:semear   (o projeto "demo" do Vitest, no banco de teste: os aliases que o motor do 9router usa só
//                       resolvem no Vitest e no webpack, não num script solto com tsx)
import { POST as chat } from '@/app/api/v1/chat/completions/route';
import { POST as messages } from '@/app/api/v1/messages/route';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { criarChave, esquemaFormularioDaChave, revogarChave } from '@/server/painel/chaves';
import { esquecerChaves } from '@/server/proxy/chave';
import { descarregarRegistros } from '@/server/proxy/registro';
import { iniciarProvedorFalso } from '@/upstream/teste/provedor-falso';

const ATOR = { id: 'demo', nome: 'Paulo Marreira', email: 'contato@marreiradigital.com.br', papel: 'owner' as const, doisFatores: true, ip: '127.0.0.1' };

async function conta(id: string, providerId: string, alias: string, rotulo: string, extra: { plano?: string; email?: string; tags?: string[]; prioridade?: number; peso?: number; credencial?: string; status?: 'paused' } = {}) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey: extra.credencial ?? `demo-${id}` });
  await db().account.create({
    data: {
      id,
      providerId,
      alias,
      label: rotulo,
      plan: extra.plano ?? null,
      email: extra.email ?? null,
      tags: extra.tags ?? [],
      priority: extra.prioridade ?? 1,
      weight: extra.peso ?? 100,
      status: extra.status ?? 'ok',
      credentials: Uint8Array.from(dados),
      dataKeyId,
    },
  });
}

export async function semearDemo(): Promise<string> {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !url.pathname.includes('teste')) {
    throw new Error(`Recusado: a demonstração só roda num banco LOCAL de teste (recebi ${url.hostname}${url.pathname}).`);
  }
  // Como atrás de um proxy reverso confiável: o IP do cliente vem no X-Forwarded-For (a chave do notebook tem lista de IPs).
  process.env.MR_PROXIES_CONFIAVEIS = '1';
  const falso = await iniciarProvedorFalso();
  const baseUrl = `${falso.url}/v1`;
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings", "KvEntry", "DataKey" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 }, prefs: { tz: 'America/Manaus' } } } });

  const provedores: Array<[id: string, nome: string, tipo: string, formato: 'openai' | 'anthropic', modelos: string[], extra?: { autoRoute?: boolean; strategy?: 'priority' | 'quota' | 'round_robin' }]> = [
    ['cc', 'Claude Code', 'oauth', 'anthropic', ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], { strategy: 'quota' }],
    ['cx', 'OpenAI Codex', 'oauth', 'openai', ['gpt-5.5-codex', 'gpt-5.5'], { strategy: 'priority' }],
    ['ag', 'Antigravity', 'oauth', 'openai', ['gemini-3-pro', 'claude-sonnet-5-5'], { strategy: 'round_robin' }],
    ['glm', 'GLM (Z.ai)', 'apikey', 'openai', ['glm-5', 'erro-500'], { strategy: 'priority' }],
    ['or', 'OpenRouter', 'apikey', 'openai', ['deepseek-v4', 'kimi-k3'], { strategy: 'priority' }],
    ['kr', 'Kiro', 'free', 'openai', ['claude-sonnet-5-5'], { autoRoute: false }],
    ['ol', 'Ollama', 'local', 'openai', ['qwen3-coder:30b'], { strategy: 'priority' }],
  ];
  for (const [id, nome, tipo, formato, modelos, extra] of provedores) {
    await db().provider.create({
      data: {
        id,
        upstreamId: formato === 'anthropic' ? `anthropic-compatible-${id}` : `openai-compatible-chat-${id}`,
        name: nome,
        kind: tipo,
        models: modelos,
        strategy: extra?.strategy ?? 'quota',
        autoRoute: extra?.autoRoute ?? true,
        config: { baseUrl },
      },
    });
  }

  await conta('cc-time-b', 'cc', 'time-b', 'Time B', { plano: 'Max 5x', email: 'time-b@exemplo.com', tags: ['time'], prioridade: 1, credencial: 'chave-erro-429' });
  await conta('cc-principal', 'cc', 'principal', 'Principal', { plano: 'Max 20x', email: 'paulo@exemplo.com', tags: ['time'], prioridade: 2 });
  await conta('cc-pessoal', 'cc', 'pessoal', 'Pessoal', { plano: 'Pro', email: 'pessoal@exemplo.com', tags: ['pessoal'], prioridade: 3 });
  await conta('cx-pro', 'cx', 'pro', 'ChatGPT Pro', { plano: 'Pro', email: 'paulo@exemplo.com', tags: ['time'] });
  await conta('cx-plus', 'cx', 'plus', 'ChatGPT Plus', { plano: 'Plus', tags: ['pessoal'], prioridade: 2, status: 'paused' });
  await conta('ag-ultra', 'ag', 'ultra', 'Google AI Ultra', { plano: 'Ultra', tags: ['time'] });
  await conta('ag-gratis', 'ag', 'gratis', 'Conta grátis', { plano: 'Grátis', tags: ['gratis'], credencial: 'chave-erro-401' });
  await conta('glm-coding', 'glm', 'coding', 'Coding Plan', { plano: 'Coding Lite' });
  await conta('or-uso', 'or', 'uso', 'Por uso', { plano: 'Pré-pago' });
  await conta('kr-free', 'kr', 'free', 'Créditos do mês', { plano: 'Grátis' });
  await conta('ol-local', 'ol', 'local', 'Notebook', { plano: 'Local' });

  const daqui = (horas: number) => new Date(Date.now() + horas * 3_600_000);
  for (const [accountId, label, usedPct, horas] of [
    ['cc-principal', 'Janela 5 h', 42, 3.2],
    ['cc-principal', 'Semanal', 63, 70],
    ['cc-time-b', 'Janela 5 h', 100, 1.5],
    ['cc-pessoal', 'Janela 5 h', 12, 4.6],
    ['cx-pro', 'Janela 5 h', 28, 2.1],
    ['ag-ultra', 'Diária', 55, 9],
    ['kr-free', 'Créditos do mês', 81, 220],
  ] as const) {
    await db().quotaWindow.create({ data: { accountId, label, usedPct, resetsAt: daqui(horas) } });
  }

  const modelos: Array<[string, string, string, number, number, number, string[]]> = [
    ['claude-opus-5-5', 'Claude Opus 5.5', 'claude', 200_000, 5, 25, ['tools', 'vision', 'reasoning']],
    ['claude-sonnet-5-5', 'Claude Sonnet 5.5', 'claude', 1_000_000, 3, 15, ['tools', 'vision', 'reasoning']],
    ['claude-haiku-5-5', 'Claude Haiku 5.5', 'claude', 200_000, 1, 5, ['tools', 'vision']],
    ['gpt-5.5-codex', 'GPT-5.5 Codex', 'gpt', 400_000, 1.25, 10, ['tools', 'reasoning']],
    ['gpt-5.5', 'GPT-5.5', 'gpt', 400_000, 1.25, 10, ['tools', 'vision', 'reasoning']],
    ['gemini-3-pro', 'Gemini 3 Pro', 'gemini', 1_000_000, 2, 12, ['tools', 'vision', 'reasoning']],
    ['glm-5', 'GLM-5', 'glm', 200_000, 0.6, 2.2, ['tools', 'reasoning']],
    ['deepseek-v4', 'DeepSeek V4', 'deepseek', 128_000, 0.27, 1.1, ['tools']],
    ['kimi-k3', 'Kimi K3', 'kimi', 256_000, 0.6, 2.5, ['tools']],
    ['qwen3-coder:30b', 'Qwen3 Coder 30B', 'qwen', 128_000, 0, 0, ['tools']],
  ];
  for (const [id, name, family, contextTokens, priceInPerM, priceOutPerM, capabilities] of modelos) {
    await db().model.create({ data: { id, name, family, contextTokens, priceInPerM, priceOutPerM, capabilities } });
  }

  await db().pool.create({ data: { id: 'claude-time', name: 'Claude do time', description: 'As assinaturas Claude do time, por folga de cota.', strategy: 'quota', sticky: true, members: { create: [{ accountId: 'cc-principal', position: 0 }, { accountId: 'cc-time-b', position: 1 }] } } });
  await db().pool.create({ data: { id: 'baratos', name: 'Baratos', description: 'Modelos de chave de API com preço baixo.', strategy: 'cost', members: { create: [{ accountId: 'glm-coding', position: 0 }, { accountId: 'or-uso', position: 1 }] } } });
  await db().combo.create({
    data: {
      id: 'dev-pesado',
      description: 'Opus nas assinaturas; se acabar, Codex; por último GLM.',
      stages: {
        create: [
          { position: 0, model: 'claude-opus-5-5', target: { type: 'pool', id: 'claude-time' }, strategy: 'quota', advanceOn: ['quota', '5xx', 'timeout'], timeoutS: 90, tries: 2, sticky: true },
          { position: 1, model: 'gpt-5.5-codex', target: { type: 'provider', id: 'cx' }, strategy: 'priority', advanceOn: ['quota', '5xx', 'timeout'], timeoutS: 90, tries: 1 },
          { position: 2, model: 'glm-5', target: { type: 'provider', id: 'glm' }, strategy: 'priority', advanceOn: ['5xx'], timeoutS: 60, tries: 1 },
        ],
      },
    },
  });
  await db().combo.create({
    data: {
      id: 'barato',
      description: 'Primeiro o local, depois os baratos por uso.',
      kind: 'models',
      stages: {
        create: [
          { position: 0, model: 'qwen3-coder:30b', target: { type: 'provider', id: 'ol' }, strategy: 'priority', advanceOn: ['5xx', 'timeout'], timeoutS: 60, tries: 1 },
          { position: 1, model: 'deepseek-v4', target: { type: 'pool', id: 'baratos' }, strategy: 'cost', advanceOn: ['quota', '5xx'], timeoutS: 60, tries: 2 },
        ],
      },
    },
  });
  await db().virtualModel.create({ data: { id: 'mr/opus', description: 'Opus onde houver folga.', model: 'claude-opus-5-5', targets: [{ type: 'pool', id: 'claude-time' }, { type: 'provider', id: 'ag' }] } });
  invalidarFoto();

  const forma = (d: Record<string, unknown>) => esquemaFormularioDaChave.parse({ responsavel: 'Paulo Marreira', modelos: {}, limites: {}, seguranca: { ips: [], origins: [] }, expiraEmDias: 90, ...d });
  const notebook = await criarChave(forma({ nome: 'Claude Code — notebook', escopo: { providers: { cc: { mode: 'all' }, ag: { mode: 'all' }, kr: { mode: 'all' } }, clientSelect: true }, limites: { rpm: 60, conc: 4, budgetMonthUsd: 0 }, seguranca: { ips: ['127.0.0.1/32', '192.168.0.0/24'], origins: [] } }), ATOR);
  const ci = await criarChave(forma({ nome: 'Codex — CI', escopo: { providers: { cx: { mode: 'selected', accounts: ['cx-pro'] } } }, modelos: { mode: 'list', list: ['gpt-5.5-codex'] }, limites: { rpm: 20, tpm: 400_000, conc: 2 }, expiraEmDias: 30 }), ATOR);
  const bots = await criarChave(forma({ nome: 'Bots internos', escopo: { providers: { glm: { mode: 'all' }, or: { mode: 'all' }, ol: { mode: 'all' }, cc: { mode: 'tag', tag: 'pessoal' } }, pools: ['baratos'] }, modelos: { mode: 'all', combos: ['barato', 'dev-pesado'] }, limites: { rpm: 120, budgetDayUsd: 2, budgetMonthUsd: 20, onBudget: 'block' }, expiraEmDias: 0 }), ATOR);
  const antiga = await criarChave(forma({ nome: 'Cursor (antigo)', escopo: { providers: { cc: { mode: 'all' } } } }), ATOR);
  await revogarChave(antiga.id, ATOR);
  esquecerChaves();

  const pedir = (rota: '/v1/chat/completions' | '/v1/messages', chave: string, modelo: string, extra: Record<string, string> = {}) => {
    const corpo = rota === '/v1/messages' ? { model: modelo, max_tokens: 256, messages: [{ role: 'user', content: 'Diga olá' }] } : { model: modelo, messages: [{ role: 'user', content: 'Diga olá' }] };
    const req = new Request(`http://127.0.0.1:20140${rota}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}`, 'x-forwarded-for': '192.168.0.23', 'user-agent': rota === '/v1/messages' ? 'claude-cli/2.1.0 (external, cli)' : 'codex_cli_rs/0.80.0', ...extra }, body: JSON.stringify(corpo) });
    return (rota === '/v1/messages' ? messages(req) : chat(req)).then((r) => r.text().then(() => r.status));
  };

  const roteiro: Array<[rota: '/v1/chat/completions' | '/v1/messages', chave: string, modelo: string, vezes: number]> = [
    ['/v1/messages', notebook.valor, 'cc/claude-sonnet-5-5', 8],
    ['/v1/messages', notebook.valor, 'claude-opus-5-5', 6],
    ['/v1/messages', notebook.valor, 'cc/claude-opus-5-5@pessoal', 2],
    ['/v1/messages', notebook.valor, 'ag/gemini-3-pro', 3],
    ['/v1/messages', notebook.valor, 'mr/opus', 2],
    ['/v1/messages', notebook.valor, 'glm/glm-5', 1],
    ['/v1/chat/completions', ci.valor, 'gpt-5.5-codex', 6],
    ['/v1/chat/completions', ci.valor, 'gpt-5.5', 1],
    ['/v1/chat/completions', bots.valor, 'barato', 4],
    ['/v1/chat/completions', bots.valor, 'dev-pesado', 3],
    ['/v1/chat/completions', bots.valor, 'or/kimi-k3', 2],
    ['/v1/chat/completions', bots.valor, 'glm/erro-500', 1],
  ];
  const contagem = new Map<number, number>();
  for (const [rota, chave, modelo, vezes] of roteiro) {
    for (let i = 0; i < vezes; i++) {
      const status = await pedir(rota, chave, modelo);
      contagem.set(status, (contagem.get(status) ?? 0) + 1);
    }
  }
  await descarregarRegistros();
  await estadoVivo().descarregar();
  // Espalha as requisições pelas últimas 24 h, para os gráficos e a lista parecerem um dia de uso.
  await db().$executeRawUnsafe(`UPDATE "RequestLog" SET at = now() - (random() * interval '23 hours')`);
  await falso.fechar();
  return `Demonstração pronta: ${[...contagem].map(([s, n]) => `${n}× ${s}`).join(', ')}.`;
}
