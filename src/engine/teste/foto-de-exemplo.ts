// Foto de exemplo para os testes do motor, tirada do `js/data/seed.js` do protótipo (os mesmos provedores, contas,
// pools, combos e regras que o Simulador do protótipo mostra). Instante fixo: quarta, 26/11/2026, 10:30 em Manaus.
import { esquemaEscopoDaChave, esquemaLimitesDaChave, esquemaModelosDaChave, esquemaSegurancaDaChave } from '../esquemas';
import type { Chave, Conta, Foto, Pedido, Provedor } from '../tipos';

export const AGORA = Date.UTC(2026, 10, 26, 14, 30);
const MIN = 60_000;

const provedor = (id: string, upstreamId: string, nome: string, tipo: string, modelos: string[], extra: Partial<Provedor> = {}): Provedor => ({
  id, upstreamId, nome, tipo, modelos, estrategia: 'quota', sticky: false, autoRoute: true, timeoutS: 90, retries: 1, ...extra,
});

const conta = (id: string, extra: Partial<Conta> = {}): Conta => {
  const [provedorId = '', alias = ''] = id.split('.');
  return { id, provedorId, alias, rotulo: alias, tags: [], prioridade: 1, peso: 100, status: 'ok', cooldownAte: null, ultimoErro: null, circuito: 'closed', cotas: [], esperasPorModelo: {}, maxSimultaneas: 0, emCurso: 0, ...extra };
};

export function fotoDeExemplo(): Foto {
  return {
    provedores: [
      provedor('cc', 'claude', 'Claude Code', 'oauth', ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], { sticky: true }),
      provedor('cx', 'codex', 'OpenAI Codex', 'oauth', ['gpt-5.5', 'gpt-5.5-codex', 'gpt-5.4-mini'], { estrategia: 'round-robin', sticky: true }),
      provedor('gh', 'github', 'GitHub Copilot', 'oauth', ['gpt-5.4', 'gpt-5.5', 'claude-sonnet-5-5'], { estrategia: 'priority' }),
      provedor('ag', 'antigravity', 'Antigravity', 'oauth', ['gemini-3-pro', 'gemini-3-flash', 'claude-sonnet-5-5'], { estrategia: 'priority' }),
      provedor('kr', 'kiro', 'Kiro', 'free', ['claude-sonnet-5-5', 'claude-haiku-5-5'], { autoRoute: false, estrategia: 'priority' }),
      provedor('glm', 'glm', 'GLM (Z.ai)', 'apikey', ['glm-5.1', 'glm-5.1-air'], { estrategia: 'priority' }),
      provedor('ds', 'deepseek', 'DeepSeek', 'apikey', ['deepseek-v4'], { estrategia: 'priority' }),
      provedor('or', 'openrouter', 'OpenRouter', 'apikey', ['claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-5.5'], { estrategia: 'cost' }),
      provedor('ol', 'ollama-local', 'Ollama local', 'local', ['qwen3-coder:30b', 'gpt-oss:20b'], { estrategia: 'priority' }),
    ],
    contas: [
      conta('cc.principal', { tags: ['time', 'pesado'], prioridade: 1, cotas: [{ rotulo: 'Janela 5 h', usadoPct: 64, renovaEm: AGORA + 72 * MIN }] }),
      conta('cc.time-b', { tags: ['time'], prioridade: 2, status: 'warn', cotas: [{ rotulo: 'Janela 5 h', usadoPct: 91, renovaEm: AGORA + 38 * MIN }] }),
      conta('cc.pessoal', { tags: ['pessoal'], prioridade: 3, status: 'cooldown', cooldownAte: AGORA + 22 * MIN, ultimoErro: '429 · janela de 5 h esgotada' }),
      conta('cx.principal', { tags: ['time'], prioridade: 1 }),
      conta('cx.secundaria', { tags: ['pessoal'], prioridade: 2 }),
      conta('gh.empresa', { tags: ['time'] }),
      conta('gh.pessoal', { tags: ['pessoal'], status: 'error', ultimoErro: '401 · token OAuth expirado', circuito: 'open' }),
      conta('ag.principal', { tags: ['time'] }),
      conta('kr.gratis', { tags: ['gratis'] }),
      conta('glm.coding', { tags: ['barato'] }),
      conta('ds.api', { tags: ['barato'] }),
      conta('or.empresa', { tags: ['pago'] }),
      conta('ol.notebook', { tags: ['gratis', 'offline'] }),
    ],
    pools: [
      { id: 'claude-max', nome: 'Claude Max', estrategia: 'quota', sticky: true, membros: ['cc.principal', 'cc.time-b'] },
      { id: 'gpt', nome: 'Família GPT', estrategia: 'round-robin', sticky: true, membros: ['cx.principal', 'cx.secundaria', 'gh.empresa'] },
    ],
    modelos: [
      { id: 'claude-opus-5-5', nome: 'Claude Opus 5.5', contexto: 200_000, capacidades: ['tools', 'vision', 'reasoning'], precoEntrada: 5, precoSaida: 25 },
      { id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5', contexto: 1_000_000, capacidades: ['tools', 'vision', 'reasoning'], precoEntrada: 3, precoSaida: 15 },
      { id: 'claude-haiku-5-5', nome: 'Claude Haiku 5.5', contexto: 200_000, capacidades: ['tools', 'vision'], precoEntrada: 1, precoSaida: 5 },
      { id: 'gpt-5.5', nome: 'GPT-5.5', contexto: 400_000, capacidades: ['tools', 'vision', 'reasoning'], precoEntrada: 1.25, precoSaida: 10 },
      { id: 'gpt-5.5-codex', nome: 'GPT-5.5 Codex', contexto: 400_000, capacidades: ['tools', 'reasoning'], precoEntrada: 1.25, precoSaida: 10 },
      { id: 'glm-5.1', nome: 'GLM-5.1', contexto: 200_000, capacidades: ['tools', 'reasoning'], precoEntrada: 0.6, precoSaida: 2.2 },
      { id: 'glm-5.1-air', nome: 'GLM-5.1 Air', contexto: 128_000, capacidades: ['tools'], precoEntrada: 0.2, precoSaida: 1.1 },
      { id: 'deepseek-v4', nome: 'DeepSeek V4', contexto: 128_000, capacidades: ['tools'], precoEntrada: 0.28, precoSaida: 0.42 },
      { id: 'qwen3-coder:30b', nome: 'Qwen3 Coder 30B', contexto: 128_000, capacidades: ['tools'], precoEntrada: 0, precoSaida: 0 },
    ],
    modelosVirtuais: [{ id: 'mr/opus', modelo: 'claude-opus-5-5', alvos: [{ type: 'pool', id: 'claude-max' }, { type: 'accounts', ids: ['or.empresa'] }] }],
    combos: [
      {
        id: 'dev-pesado',
        ativo: true,
        estagios: [
          { modelo: 'claude-opus-5-5', alvo: { type: 'pool', id: 'claude-max' }, estrategia: 'quota', avancaEm: ['quota', '5xx', 'timeout'], timeoutS: 120, tentativas: 2, sticky: true },
          { modelo: 'gpt-5.5-codex', alvo: { type: 'accounts', ids: ['cx.principal', 'cx.secundaria'] }, estrategia: 'round-robin', avancaEm: ['quota', '5xx', 'timeout'], timeoutS: 90, tentativas: 2, sticky: false },
          { modelo: 'glm-5.1', alvo: { type: 'provider', id: 'glm' }, estrategia: 'priority', avancaEm: ['quota', '5xx'], timeoutS: 90, tentativas: 2, sticky: false },
        ],
      },
      {
        id: 'rapido-barato',
        ativo: true,
        estagios: [
          { modelo: 'glm-5.1-air', alvo: { type: 'provider', id: 'glm' }, estrategia: 'priority', avancaEm: ['quota', '5xx', 'timeout'], timeoutS: 30, tentativas: 2, sticky: false },
          { modelo: 'deepseek-v4', alvo: { type: 'provider', id: 'ds' }, estrategia: 'priority', avancaEm: ['5xx', 'timeout'], timeoutS: 30, tentativas: 2, sticky: false },
          { modelo: 'qwen3-coder:30b', alvo: { type: 'accounts', ids: ['ol.notebook'] }, estrategia: 'priority', avancaEm: ['5xx', 'timeout'], timeoutS: 60, tentativas: 1, sticky: false },
        ],
      },
      { id: 'revisao-codigo', ativo: true, estagios: [{ modelo: 'gpt-5.5', alvo: { type: 'pool', id: 'gpt' }, estrategia: 'latency', avancaEm: ['quota', '5xx', 'timeout'], timeoutS: 90, tentativas: 2, sticky: true }] },
      { id: 'offline', ativo: false, estagios: [{ modelo: 'qwen3-coder:30b', alvo: { type: 'accounts', ids: ['ol.notebook'] }, estrategia: 'priority', avancaEm: ['5xx'], timeoutS: 180, tentativas: 1, sticky: false }] },
    ],
    regras: [
      {
        id: 'r1',
        nome: 'Tarefas de fundo do Claude Code vão para o combo barato',
        ativa: true,
        condicoes: [
          { campo: 'client', op: 'contains', valor: 'claude-cli' },
          { campo: 'model', op: 'matches', valor: '*haiku*' },
        ],
        acao: { tipo: 'route', para: 'rapido-barato' },
      },
    ],
    padroes: { estrategia: 'quota', timeoutS: 90, retries: 1, fuso: 'America/Manaus', idioma: 'pt-BR' },
    estatisticas: {},
  };
}

export function chaveDeExemplo(extra: { escopo?: unknown; modelos?: unknown; limites?: unknown; seguranca?: unknown } & Partial<Pick<Chave, 'id' | 'nome' | 'status' | 'expiraEm'>> = {}): Chave {
  return {
    id: extra.id ?? 'key.notebook',
    nome: extra.nome ?? 'Claude Code — notebook',
    status: extra.status ?? 'active',
    expiraEm: extra.expiraEm ?? null,
    escopo: esquemaEscopoDaChave.parse(
      extra.escopo ?? {
        providers: { cc: { mode: 'selected', accounts: ['cc.principal', 'cc.time-b'] }, cx: { mode: 'all' }, glm: { mode: 'all' }, ds: { mode: 'all' }, ol: { mode: 'all' }, or: { mode: 'all' }, kr: { mode: 'all' } },
        pools: ['claude-max'],
        clientSelect: true,
      },
    ),
    modelos: esquemaModelosDaChave.parse(extra.modelos ?? {}),
    limites: esquemaLimitesDaChave.parse(extra.limites ?? {}),
    seguranca: esquemaSegurancaDaChave.parse(extra.seguranca ?? {}),
  };
}

export function pedidoDeExemplo(extra: Partial<Pedido> = {}): Pedido {
  return {
    chave: chaveDeExemplo(),
    modelo: 'claude-opus-5-5',
    contasDoCabecalho: [],
    excluirDoCabecalho: [],
    estrategiaDoCabecalho: null,
    userAgent: 'teste/1.0',
    endpoint: '/v1/messages',
    tokensDeEntrada: 12_000,
    temImagem: false,
  temAudio: false,
  temVideo: false,
    garanteSchema: null,
    sessao: null,
    ip: '127.0.0.1',
    gasto: { diaUsd: 0, mesUsd: 0 },
    agora: AGORA,
    aleatorio: () => 0,
    afinidade: () => null,
    rodizio: () => 0,
    ...extra,
  };
}
