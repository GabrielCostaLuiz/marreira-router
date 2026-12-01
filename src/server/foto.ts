// A foto da instância para o motor de roteamento: lida do banco, convertida para os tipos do motor e guardada em
// memória. O caminho quente do proxy não consulta o banco a cada requisição: quem grava configuração chama
// `invalidarFoto()`, e um prazo curto de validade cobre o que for gravado por fora (ex.: outro processo).
// O estado VIVO das contas (espera, circuito) vem por cima, do `estado.ts`. As credenciais ficam fora da foto (nem são
// lidas aqui): o motor nunca as vê; `proxy/credenciais.ts` as decifra só na hora da tentativa.
import type { Estrategia as EstrategiaDoBanco } from '@/generated/prisma/client';
import { esquemaAlvo, esquemaAlvosDoModeloVirtual, esquemaConfiguracao, esquemaEsperasPorModelo, esquemaEscopoDaChave, esquemaLimitesDaChave, esquemaModelosDaChave, esquemaOpcoesDoCombo, esquemaPoliticaHerdavel, esquemaSegurancaDaChave, type Configuracao, type Estrategia, type OpcoesDoCombo, type PoliticaHerdavel, type PortaoDeAvanco } from '@/engine/esquemas';
import { esquemaAcao, esquemaCondicoes, type Regra } from '@/engine/regras';
import type { Chave, Foto } from '@/engine/tipos';
import { IDIOMA_PADRAO, type Idioma } from '@/i18n/idioma';
import { logDaArea } from '@/lib/log';
import { db } from '@/server/db';
import { unicoNoProcesso } from '@/server/unico';

const log = logDaArea('foto');
const VALIDADE_MS = 10_000;

/** O banco guarda `round_robin`/`least_used` (identificador do enum); o motor e o cliente usam `round-robin`. */
export const estrategiaDoBanco = (e: EstrategiaDoBanco): Estrategia => e.replace('_', '-') as Estrategia;
export const estrategiaParaOBanco = (e: Estrategia): EstrategiaDoBanco => e.replace('-', '_') as EstrategiaDoBanco;

export type ConfigNaFoto = { baseUrl?: string; headers: Record<string, string>; thinking: string; compressao: PoliticaHerdavel };

export type FotoDoServidor = {
  foto: Foto;
  configuracao: Configuracao;
  /** Provedor → baseUrl e cabeçalhos da config (vão junto da credencial para o motor) e a política de compressão. */
  configDosProvedores: Map<string, ConfigNaFoto>;
  /** Combo → os ajustes dele. */
  opcoesDosCombos: Map<string, OpcoesDoCombo>;
  tiradaEm: number;
};

// Um por processo (ver `unico.ts`): quem invalida é a ação do painel, e quem lê é o proxy, noutra cópia deste módulo.
const estado = unicoNoProcesso('foto', () => ({ atual: null as FotoDoServidor | null, carregando: null as Promise<FotoDoServidor> | null, geracao: 0 }));

function lerJson<T>(esquema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }, valor: unknown, onde: string): T | null {
  const r = esquema.safeParse(valor);
  if (!r.success) {
    log.warn({ onde }, 'valor Json fora da forma esperada: ignorado');
    return null;
  }
  return r.data;
}

async function tirarFoto(): Promise<FotoDoServidor> {
  const [provedores, contas, pools, modelos, virtuais, combos, regras, configuracao] = await Promise.all([
    db().provider.findMany({ orderBy: { id: 'asc' } }),
    db().account.findMany({ omit: { credentials: true }, include: { quotas: true }, orderBy: [{ providerId: 'asc' }, { priority: 'asc' }, { alias: 'asc' }] }),
    db().pool.findMany({ include: { members: { orderBy: { position: 'asc' } } } }),
    db().model.findMany(),
    db().virtualModel.findMany(),
    db().combo.findMany({ include: { stages: { orderBy: { position: 'asc' } } } }),
    db().rule.findMany({ orderBy: { position: 'asc' } }),
    db().settings.findUnique({ where: { id: 1 } }),
  ]);
  const config = esquemaConfiguracao.parse(configuracao?.data ?? {});

  const configDosProvedores = new Map<string, ConfigNaFoto>();
  for (const p of provedores) {
    const c = (p.config ?? {}) as Record<string, unknown>;
    configDosProvedores.set(p.id, {
      ...(typeof c.baseUrl === 'string' ? { baseUrl: c.baseUrl } : {}),
      headers: (c.headers as Record<string, string>) ?? {},
      thinking: typeof c.thinking === 'string' ? c.thinking : 'auto',
      compressao: esquemaPoliticaHerdavel.catch(esquemaPoliticaHerdavel.parse({})).parse(c.compressao ?? {}),
    });
  }

  const foto: Foto = {
    provedores: provedores.map((p) => ({
      id: p.id,
      upstreamId: p.upstreamId,
      nome: p.name,
      tipo: p.kind,
      estrategia: estrategiaDoBanco(p.strategy),
      sticky: p.sticky,
      autoRoute: p.autoRoute,
      modelos: p.models,
      timeoutS: p.timeoutS,
      retries: p.retries,
    })),
    contas: contas.map((c) => ({
      id: c.id,
      provedorId: c.providerId,
      alias: c.alias,
      rotulo: c.label,
      tags: c.tags,
      prioridade: c.priority,
      peso: c.weight,
      status: c.status,
      cooldownAte: c.cooldownUntil?.getTime() ?? null,
      ultimoErro: c.lastError,
      circuito: c.circuit,
      cotas: c.quotas.map((q) => ({ rotulo: q.label, usadoPct: q.usedPct, renovaEm: q.resetsAt?.getTime() ?? null })),
      esperasPorModelo: lerJson(esquemaEsperasPorModelo, c.modelCooldowns, `Account ${c.id}.modelCooldowns`) ?? {},
      maxSimultaneas: c.maxConcurrent,
      emCurso: 0,
    })),
    pools: pools.map((p) => ({ id: p.id, nome: p.name, estrategia: estrategiaDoBanco(p.strategy), sticky: p.sticky, membros: p.members.map((m) => m.accountId) })),
    modelos: modelos.map((m) => ({ id: m.id, nome: m.name, contexto: m.contextTokens, capacidades: m.capabilities, precoEntrada: Number(m.priceInPerM), precoSaida: Number(m.priceOutPerM) })),
    modelosVirtuais: virtuais.flatMap((v) => {
      const alvos = lerJson(esquemaAlvosDoModeloVirtual, v.targets, `VirtualModel ${v.id}`);
      return alvos ? [{ id: v.id, modelo: v.model, alvos }] : [];
    }),
    combos: combos.map((c) => ({
      id: c.id,
      ativo: c.active,
      estagios: c.stages.flatMap((e) => {
        const alvo = lerJson(esquemaAlvo, e.target, `ComboStage ${c.id}#${e.position}`);
        return alvo
          ? [{ modelo: e.model, alvo, estrategia: estrategiaDoBanco(e.strategy), avancaEm: e.advanceOn as PortaoDeAvanco[], timeoutS: e.timeoutS, tentativas: e.tries, sticky: e.sticky }]
          : [];
      }),
    })),
    regras: regras.flatMap((r): Regra[] => {
      const condicoes = lerJson(esquemaCondicoes, r.conditions, `Rule ${r.id}`);
      const acao = lerJson(esquemaAcao, r.action, `Rule ${r.id}`);
      return condicoes && acao ? [{ id: r.id, nome: r.name, ativa: r.active, condicoes, acao }] : [];
    }),
    padroes: { estrategia: config.defaults.strategy, timeoutS: config.defaults.timeoutS, retries: config.defaults.retries, fuso: config.prefs.tz, idioma: config.prefs.idioma },
    estatisticas: {},
  };

  return {
    foto,
    configuracao: config,
    configDosProvedores,
    opcoesDosCombos: new Map(combos.map((c) => [c.id, lerJson(esquemaOpcoesDoCombo, c.options, `Combo ${c.id}.options`) ?? esquemaOpcoesDoCombo.parse({})])),
    tiradaEm: Date.now(),
  };
}

/** A foto atual (do cache, se ainda válida). Carregamentos concorrentes compartilham a mesma leitura do banco. */
export async function obterFoto(): Promise<FotoDoServidor> {
  if (estado.atual && Date.now() - estado.atual.tiradaEm < VALIDADE_MS) return estado.atual;
  if (!estado.carregando) {
    // Leitura que começou ANTES de uma invalidação não vira a foto guardada: ela pode ter lido o banco antes da
    // gravação que motivou a invalidação, e ficaria valendo pelo prazo inteiro.
    const geracao = estado.geracao;
    const leitura = tirarFoto()
      .then((nova) => {
        if (estado.geracao === geracao) estado.atual = nova;
        return nova;
      })
      .finally(() => {
        if (estado.carregando === leitura) estado.carregando = null;
      });
    estado.carregando = leitura;
  }
  return estado.carregando;
}

/** Quem grava configuração chama isto: a próxima requisição lê do banco de novo. */
export function invalidarFoto(): void {
  estado.atual = null;
  estado.carregando = null;
  estado.geracao += 1;
}

/**
 * Converte uma linha de ApiKey para o tipo do motor. Escopo ou modelos fora da forma viram o padrão mais restrito (nada).
 * Segurança e limites não têm um padrão restrito que sirva: o vazio é "qualquer IP" e "sem teto". Ilegíveis, a chave não
 * autentica (o log diz qual coluna).
 */
export function chaveDoBanco(linha: {
  id: string;
  name: string;
  status: 'active' | 'revoked';
  expiresAt: Date | null;
  scope: unknown;
  models: unknown;
  limits: unknown;
  security: unknown;
}): Chave {
  const limites = lerJson(esquemaLimitesDaChave, linha.limits, `ApiKey ${linha.id}.limits`);
  const seguranca = lerJson(esquemaSegurancaDaChave, linha.security, `ApiKey ${linha.id}.security`);
  return {
    id: linha.id,
    nome: linha.name,
    status: limites && seguranca ? linha.status : 'revoked',
    expiraEm: linha.expiresAt?.getTime() ?? null,
    escopo: lerJson(esquemaEscopoDaChave, linha.scope, `ApiKey ${linha.id}.scope`) ?? esquemaEscopoDaChave.parse({}),
    modelos: lerJson(esquemaModelosDaChave, linha.models, `ApiKey ${linha.id}.models`) ?? esquemaModelosDaChave.parse({ mode: 'list' }),
    limites: limites ?? esquemaLimitesDaChave.parse({}),
    seguranca: seguranca ?? esquemaSegurancaDaChave.parse({}),
  };
}

/**
 * O idioma da instância (`Settings.prefs.idioma`): vale para quem chega sem escolha e sem navegador que diga, e para o
 * que não tem ninguém olhando (rastro e auditoria gravados, erros de `/v1`). Sem banco (o build do Next), o padrão.
 */
export async function idiomaDaInstancia(): Promise<Idioma> {
  try {
    return (await obterFoto()).configuracao.prefs.idioma;
  } catch {
    return IDIOMA_PADRAO;
  }
}
