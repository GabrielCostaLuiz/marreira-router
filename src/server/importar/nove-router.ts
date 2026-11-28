// Importar um 9router: lê o banco SQLite dele (`%APPDATA%\9router\db\data.sqlite` no Windows, `~/.9router/db` no
// Linux), mostra uma prévia e cria provedores, contas (credenciais cifradas no cofre) e combos (cada modelo vira um
// estágio). Nada aqui chama provedor nem renova token: a credencial vai para o cofre como veio.
//
// O que NÃO vem, de propósito: as chaves de API antigas (não têm escopo; a importação gera uma nova), o histórico de
// uso (fica no 9router), provedores compatíveis próprios (criar em Provedores) e ajustes sem equivalente aqui.
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { PORTOES_DE_AVANCO, type Estrategia } from '@/engine/esquemas';
import { auditar } from '@/server/auditoria';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { Recusa, type Ator } from '@/server/painel/acao';
import { esquemaFormularioDaChave, criarChave } from '@/server/painel/chaves';
import { criarCombo, esquemaFormularioDoCombo } from '@/server/painel/combos';
import { garantirProvedorDoCatalogo } from '@/server/painel/provedores';
import { itemDoCatalogo, itemPeloApelido, type ItemDoCatalogo } from '@/upstream/catalogo';

// ─── Leitura do arquivo ─────────────────────────────────────────────────────────────────────────────────────────

export type ConexaoDo9router = { id: string; provedor: string; tipo: string; nome: string; email: string | null; prioridade: number; ativa: boolean; dados: Record<string, unknown> };

export type FonteDo9router = {
  versao: string | null;
  conexoes: ConexaoDo9router[];
  combos: { nome: string; modelos: string[]; estrategia: string | null }[];
  /** Apelido do provedor no 9router (`gc`, `ag`) → ids de modelos próprios. */
  modelosProprios: Record<string, string[]>;
  /** Id ou apelido do provedor → modelos desligados. */
  modelosDesligados: Record<string, string[]>;
  /** Id do provedor → estratégia de troca de conta do 9router (`fill-first`, `round-robin`…). */
  estrategias: Record<string, string>;
  chavesAntigas: number;
  nosCompativeis: number;
  historico: number;
  ajustesSemEquivalente: string[];
};

const objeto = (texto: unknown): Record<string, unknown> => {
  try {
    const v = JSON.parse(String(texto ?? ''));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};
const lista = (texto: unknown): unknown[] => {
  try {
    const v = JSON.parse(String(texto ?? ''));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export function lerFonteDo9router(caminho: string): FonteDo9router {
  let banco: DatabaseSync;
  try {
    banco = new DatabaseSync(caminho, { readOnly: true });
  } catch {
    throw new Recusa('Não consegui abrir o arquivo como banco SQLite. Envie o data.sqlite da pasta db do 9router.', 'Arquivo não reconhecido');
  }
  try {
    const tabelas = new Set(banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => String(t.name)));
    if (!tabelas.has('providerConnections') || !tabelas.has('combos')) {
      throw new Recusa('Este arquivo não parece o banco de um 9router: faltam as tabelas de conexões e de combos.', 'Arquivo não reconhecido');
    }
    const todas = (sql: string) => (banco.prepare(sql).all() as Record<string, unknown>[]);
    const contar = (tabela: string) => (tabelas.has(tabela) ? Number(banco.prepare(`SELECT count(*) AS n FROM "${tabela}"`).get()?.n ?? 0) : 0);
    const kv = tabelas.has('kv') ? todas('SELECT scope, key, value FROM kv') : [];
    const ajustes = tabelas.has('settings') ? objeto(banco.prepare('SELECT data FROM settings LIMIT 1').get()?.data) : {};
    const meta = tabelas.has('_meta') ? Object.fromEntries(todas('SELECT key, value FROM _meta').map((m) => [String(m.key), String(m.value)])) : {};

    const modelosProprios: Record<string, string[]> = {};
    for (const linha of kv.filter((k) => k.scope === 'customModels')) {
      const [apelido, id, tipo] = String(linha.key).split('|');
      if (apelido && id && (!tipo || tipo === 'llm')) (modelosProprios[apelido] ??= []).push(id);
    }
    const modelosDesligados: Record<string, string[]> = {};
    for (const linha of kv.filter((k) => k.scope === 'disabledModels')) modelosDesligados[String(linha.key)] = lista(linha.value).map(String);

    const estrategias: Record<string, string> = {};
    for (const [provedor, cfg] of Object.entries((ajustes.providerStrategies ?? {}) as Record<string, { fallbackStrategy?: string }>)) {
      if (cfg?.fallbackStrategy) estrategias[provedor] = cfg.fallbackStrategy;
    }
    const estrategiasDeCombo = (ajustes.comboStrategies ?? {}) as Record<string, { fallbackStrategy?: string }>;
    const semEquivalente: string[] = [];
    if (Object.keys((ajustes.providerThinking ?? {}) as object).length) semEquivalente.push('raciocínio forçado por provedor (ajuste em cada provedor aqui)');
    if ((ajustes.capacityAdapter as { vision?: { enabled?: boolean } } | undefined)?.vision?.enabled) semEquivalente.push('adaptador de visão (aqui a candidata sem visão sai sozinha do pedido com imagem)');

    return {
      versao: meta.appVersion ?? null,
      conexoes: todas('SELECT id, provider, authType, name, email, priority, isActive, data FROM providerConnections ORDER BY provider, priority').map((c) => ({
        id: String(c.id),
        provedor: String(c.provider),
        tipo: String(c.authType ?? ''),
        nome: String(c.name ?? ''),
        email: c.email ? String(c.email) : null,
        prioridade: Number(c.priority ?? 1),
        ativa: Number(c.isActive ?? 1) === 1,
        dados: objeto(c.data),
      })),
      combos: todas('SELECT name, models FROM combos ORDER BY createdAt').map((c) => ({
        nome: String(c.name),
        modelos: lista(c.models).map(String),
        estrategia: estrategiasDeCombo[String(c.name)]?.fallbackStrategy ?? null,
      })),
      modelosProprios,
      modelosDesligados,
      estrategias,
      chavesAntigas: contar('apiKeys'),
      nosCompativeis: contar('providerNodes'),
      historico: contar('usageHistory'),
      ajustesSemEquivalente: semEquivalente,
    };
  } finally {
    banco.close();
  }
}

// ─── Prévia (pura: o que vai acontecer com o banco de hoje) ──────────────────────────────────────────────────────

export type SituacaoDaConta = 'importar' | 'ja-existe' | 'sem-provedor';

export type ContaNaPrevia = {
  origemId: string;
  prefixo: string | null;
  provedor: string;
  alias: string;
  rotulo: string;
  identificacao: string;
  tipo: 'oauth' | 'apikey' | string;
  ativa: boolean;
  prioridade: number;
  expiraEm: string | null;
  situacao: SituacaoDaConta;
  motivo: string | null;
};

export type ProvedorNaPrevia = { prefixo: string; upstreamId: string; nome: string; novo: boolean; estrategia: Estrategia | null; modelos: number; proprios: string[]; desligados: string[] };

export type ComboNaPrevia = { nome: string; id: string; estagios: { prefixo: string; modelo: string }[]; ignorados: { ref: string; motivo: string }[]; situacao: 'importar' | 'ja-existe' | 'sem-estagio'; aviso: string | null };

export type PreviaDaImportacao = {
  versao: string | null;
  provedores: ProvedorNaPrevia[];
  contas: ContaNaPrevia[];
  combos: ComboNaPrevia[];
  avisos: string[];
  ficaDeFora: string[];
};

export type EstadoAtual = { provedores: { id: string; upstreamId: string; modelos: string[] }[]; contas: { providerId: string; alias: string; email: string | null }[]; combos: string[] };

const ESTRATEGIA_DO_9ROUTER: Record<string, Estrategia> = { 'fill-first': 'priority', 'round-robin': 'round-robin', random: 'random', 'least-used': 'least-used', latency: 'latency', cost: 'cost' };

/** O 9router chama provedores pelo id (`antigravity`) nas conexões e pelo apelido (`ag`, `deepseek`) em combos. */
const itemDe = (nome: string): ItemDoCatalogo | null => itemDoCatalogo(nome) ?? itemPeloApelido(nome);

function slug(texto: string, max: number): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');
}

function identificacaoDe(c: ConexaoDo9router): string {
  if (c.email) return c.email;
  const chave = typeof c.dados.apiKey === 'string' ? c.dados.apiKey : null;
  if (chave) return `chave …${chave.slice(-4)}`;
  return c.nome || c.id.slice(0, 8);
}

export function planejarImportacao(fonte: FonteDo9router, atual: EstadoAtual): PreviaDaImportacao {
  const prefixoDe = new Map<string, string | null>(); // upstreamId → id do provedor aqui (existente ou o do catálogo)
  const conflitoDe = new Map<string, string>();
  const aliasesUsados = new Map<string, Set<string>>();
  const usados = (prefixo: string) => {
    let s = aliasesUsados.get(prefixo);
    if (!s) aliasesUsados.set(prefixo, (s = new Set(atual.contas.filter((c) => c.providerId === prefixo).map((c) => c.alias))));
    return s;
  };

  const resolverPrefixo = (item: ItemDoCatalogo): string | null => {
    if (prefixoDe.has(item.upstreamId)) return prefixoDe.get(item.upstreamId)!;
    const existente = atual.provedores.find((p) => p.upstreamId === item.upstreamId);
    let prefixo: string | null = existente?.id ?? item.prefixo;
    if (!existente && atual.provedores.some((p) => p.id === item.prefixo)) {
      conflitoDe.set(item.upstreamId, `O prefixo ${item.prefixo}/ já é de outro provedor aqui.`);
      prefixo = null;
    }
    prefixoDe.set(item.upstreamId, prefixo);
    return prefixo;
  };

  const contas: ContaNaPrevia[] = fonte.conexoes.map((c) => {
    const item = itemDe(c.provedor);
    const identificacao = identificacaoDe(c);
    const base = { origemId: c.id, provedor: item?.nome ?? c.provedor, rotulo: c.nome || identificacao, identificacao, tipo: c.tipo, ativa: c.ativa, prioridade: c.prioridade, expiraEm: typeof c.dados.expiresAt === 'string' ? c.dados.expiresAt : null };
    if (!item) return { ...base, prefixo: null, alias: '', situacao: 'sem-provedor' as const, motivo: `O motor não conhece o provedor “${c.provedor}”.` };
    const prefixo = resolverPrefixo(item);
    if (!prefixo) return { ...base, prefixo: null, alias: '', situacao: 'sem-provedor' as const, motivo: conflitoDe.get(item.upstreamId) ?? null };
    if (atual.contas.some((a) => a.providerId === prefixo && a.email === identificacao)) return { ...base, prefixo, alias: '', situacao: 'ja-existe' as const, motivo: `Já existe uma conta ${prefixo}/ com ${identificacao}.` };
    const s = usados(prefixo);
    // O 9router costuma usar o e-mail como nome da conta: aí o apelido é a parte antes do @.
    const nomeDoApelido = c.nome && !c.nome.includes('@') ? c.nome : (c.nome || c.email || '').split('@')[0] ?? '';
    const raiz = slug(nomeDoApelido, 20) || `conta-${c.prioridade}`;
    let alias = raiz.length >= 2 ? raiz : `conta-${raiz}`;
    for (let n = 2; s.has(alias); n++) alias = `${raiz.slice(0, 20)}-${n}`;
    s.add(alias);
    return { ...base, prefixo, alias, situacao: 'importar' as const, motivo: null };
  });

  // Provedores que as contas importáveis vão usar.
  const provedores: ProvedorNaPrevia[] = [];
  const servidosPor = new Map(atual.provedores.map((p) => [p.id, p.modelos]));
  for (const c of contas.filter((x) => x.situacao === 'importar')) {
    const item = itemDe(fonte.conexoes.find((x) => x.id === c.origemId)!.provedor)!;
    if (provedores.some((p) => p.upstreamId === item.upstreamId)) continue;
    const novo = !atual.provedores.some((p) => p.upstreamId === item.upstreamId);
    const proprios = [...new Set(item.apelidos.flatMap((a) => fonte.modelosProprios[a] ?? []))];
    const desligados = [...new Set(item.apelidos.flatMap((a) => fonte.modelosDesligados[a] ?? []))];
    const bruta = item.apelidos.map((a) => fonte.estrategias[a]).find(Boolean);
    const servidos = [...new Set([...item.modelos.map((m) => m.id), ...proprios])].filter((m) => !desligados.includes(m));
    if (novo) servidosPor.set(c.prefixo!, servidos);
    provedores.push({
      prefixo: c.prefixo!,
      upstreamId: item.upstreamId,
      nome: item.nome,
      novo,
      estrategia: bruta ? (ESTRATEGIA_DO_9ROUTER[bruta] ?? null) : null,
      modelos: servidos.length,
      proprios,
      desligados,
    });
  }

  // Combos: cada modelo da lista vira um estágio, na ordem.
  const prefixosServidos = new Set([...atual.provedores.map((p) => p.id), ...provedores.map((p) => p.prefixo)]);
  const combos: ComboNaPrevia[] = fonte.combos.map((combo) => {
    const id = slug(combo.nome, 40).padEnd(2, '0');
    const estagios: ComboNaPrevia['estagios'] = [];
    const ignorados: ComboNaPrevia['ignorados'] = [];
    for (const ref of combo.modelos) {
      const barra = ref.indexOf('/');
      const item = barra > 0 ? itemDe(ref.slice(0, barra)) : null;
      const prefixo = item ? (atual.provedores.find((p) => p.upstreamId === item.upstreamId)?.id ?? provedores.find((p) => p.upstreamId === item.upstreamId)?.prefixo) : undefined;
      if (!item || !prefixo || !prefixosServidos.has(prefixo)) ignorados.push({ ref, motivo: item ? `nenhuma conta de ${item.nome} aqui` : 'provedor desconhecido' });
      else if (!(servidosPor.get(prefixo) ?? []).some((m) => m === ref.slice(barra + 1) || m === '*')) ignorados.push({ ref, motivo: `${item.nome} não serve esse modelo aqui` });
      else if (estagios.length >= 8) ignorados.push({ ref, motivo: 'o combo aqui vai até 8 estágios' });
      else estagios.push({ prefixo, modelo: ref.slice(barra + 1) });
    }
    const aviso = combo.estrategia && combo.estrategia !== 'fallback' && combo.estrategia !== 'fill-first' ? `A estratégia “${combo.estrategia}” do combo não existe aqui: os modelos viram estágios em ordem (o próximo entra quando o anterior falha).` : null;
    const situacao = atual.combos.includes(id) ? 'ja-existe' : estagios.length ? 'importar' : 'sem-estagio';
    return { nome: combo.nome, id, estagios, ignorados, situacao, aviso };
  });

  const avisos: string[] = [];
  if (contas.some((c) => c.situacao === 'importar' && c.tipo === 'oauth')) {
    avisos.push(
      'As contas de assinatura (OAuth) vêm com o MESMO refresh token do 9router. Se os dois renovarem o token, o provedor pode derrubar a sessão (o Codex troca o refresh token a cada renovação). Depois de importar, desligue essas contas no 9router de origem ou refaça o login aqui.',
    );
  }
  const ficaDeFora = [
    fonte.chavesAntigas ? (fonte.chavesAntigas === 1 ? 'A chave de API antiga não vem (não tem escopo): a importação pode gerar uma nova.' : `As ${fonte.chavesAntigas} chaves de API antigas não vêm (não têm escopo): a importação pode gerar uma nova.`) : '',
    fonte.historico ? `O histórico de uso (${fonte.historico} registros) fica no 9router.` : '',
    fonte.nosCompativeis ? `${fonte.nosCompativeis} provedor(es) compatível(is) próprio(s): crie em Provedores com o mesmo endereço.` : '',
    ...Object.keys(fonte.modelosProprios)
      .filter((a) => !provedores.some((p) => itemDe(p.upstreamId)?.apelidos.includes(a)))
      .map((a) => `Modelos próprios de ${itemDe(a)?.nome ?? a} (${fonte.modelosProprios[a]!.length}): o arquivo não tem conta desse provedor.`),
    ...fonte.ajustesSemEquivalente.map((a) => `Sem equivalente direto: ${a}.`),
  ].filter(Boolean);

  return { versao: fonte.versao, provedores, contas, combos, avisos, ficaDeFora };
}

// ─── Aplicar ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Estado de uso do 9router que não é credencial (cooldown, contadores, travas de modelo): não vai para o cofre. */
const ESTADO_DO_9ROUTER = /^(testStatus|errorCode|backoffLevel|lastUsedAt|consecutiveUseCount|lastError|lastErrorAt|lastRefreshAt|lastPingAt|lastPingedResetAt|lastPingedResetKey|lastTestAt|expiresIn|rateLimitedUntil|cooldownUntil|modelLock_.+)$/;

export function credencialDoMotor(dados: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(dados).filter(([k, v]) => !ESTADO_DO_9ROUTER.test(k) && v !== null && v !== undefined));
}

export async function estadoAtual(): Promise<EstadoAtual> {
  const [provedores, contas, combos] = await Promise.all([
    db().provider.findMany({ select: { id: true, upstreamId: true, models: true } }),
    db().account.findMany({ select: { providerId: true, alias: true, email: true } }),
    db().combo.findMany({ select: { id: true } }),
  ]);
  return { provedores: provedores.map((p) => ({ id: p.id, upstreamId: p.upstreamId, modelos: p.models })), contas, combos: combos.map((c) => c.id) };
}

export type EscolhaDaImportacao = { contas: string[]; combos: boolean; gerarChave: boolean };

export type ResultadoDaImportacao = { provedoresNovos: string[]; contas: string[]; combos: string[]; falhas: string[]; chave: { nome: string; valor: string } | null };

export async function aplicarImportacao(fonte: FonteDo9router, escolha: EscolhaDaImportacao, ator: Ator, podeCriarChave: boolean): Promise<ResultadoDaImportacao> {
  // A prévia de novo, com o banco de agora: o que mudou entre a prévia e o clique não é sobrescrito.
  const previa = planejarImportacao(fonte, await estadoAtual());
  const escolhidas = previa.contas.filter((c) => c.situacao === 'importar' && escolha.contas.includes(c.origemId));
  if (!escolhidas.length && !escolha.combos) throw new Recusa('Nada para importar: marque ao menos uma conta ou os combos.', 'Nada escolhido');
  const resultado: ResultadoDaImportacao = { provedoresNovos: [], contas: [], combos: [], falhas: [], chave: null };

  for (const p of previa.provedores.filter((x) => escolhidas.some((c) => c.prefixo === x.prefixo))) {
    const item = itemDoCatalogo(p.upstreamId)!;
    const modelos = [...new Set([...item.modelos.map((m) => m.id), ...p.proprios])].filter((m) => !p.desligados.includes(m));
    const { criado } = await garantirProvedorDoCatalogo(item, ator, { estrategia: p.estrategia ?? undefined, modelos });
    if (criado) resultado.provedoresNovos.push(p.prefixo);
  }

  for (const c of escolhidas.sort((a, b) => a.prioridade - b.prioridade)) {
    const origem = fonte.conexoes.find((x) => x.id === c.origemId)!;
    const id = randomUUID();
    const { dados, dataKeyId } = await cofre().cifrarCredencial(id, credencialDoMotor(origem.dados));
    const prioridade = (await db().account.count({ where: { providerId: c.prefixo! } })) + 1;
    const expira = c.expiraEm ? new Date(c.expiraEm) : null;
    await db().account.create({
      data: {
        id,
        providerId: c.prefixo!,
        alias: c.alias,
        label: c.rotulo.slice(0, 80),
        email: c.identificacao,
        tags: ['importada'],
        priority: prioridade,
        status: c.ativa ? 'ok' : 'paused',
        credentials: Uint8Array.from(dados),
        dataKeyId,
        tokenExpiresAt: expira && !Number.isNaN(expira.getTime()) ? expira : null,
      },
    });
    resultado.contas.push(`${c.prefixo}@${c.alias}`);
    await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'conta.importada', alvo: `${c.prefixo}@${c.alias}`, detalhe: `do 9router (${c.tipo})`, ip: ator.ip, depois: { provedor: c.prefixo, alias: c.alias, identificacao: c.identificacao, ativa: c.ativa } });
  }
  invalidarFoto();

  if (escolha.combos) {
    const contasPorProvedor = new Map((await db().account.groupBy({ by: ['providerId'], _count: { _all: true } })).map((g) => [g.providerId, g._count._all]));
    // O estágio herda a afinidade do provedor (assinatura nasce com ela: o cache de prompt fica na mesma conta).
    const afinidade = new Map((await db().provider.findMany({ select: { id: true, sticky: true } })).map((p) => [p.id, p.sticky]));
    for (const combo of previa.combos.filter((x) => x.situacao === 'importar')) {
      const estagios = combo.estagios.filter((e) => contasPorProvedor.get(e.prefixo));
      if (!estagios.length) continue;
      try {
        const dados = esquemaFormularioDoCombo.parse({
          nome: combo.id,
          descricao: `Importado do 9router (“${combo.nome}”).`,
          ativo: true,
          estagios: estagios.map((e) => ({
            modelo: e.modelo,
            alvo: { type: 'provider', id: e.prefixo },
            estrategia: previa.provedores.find((p) => p.prefixo === e.prefixo)?.estrategia ?? 'priority',
            // O combo do 9router recua para o próximo modelo em qualquer falha que não seja do pedido.
            avancaEm: PORTOES_DE_AVANCO.filter((p) => p !== 'budget'),
            timeoutS: 90,
            tentativas: Math.min(6, Math.max(1, contasPorProvedor.get(e.prefixo) ?? 1)),
            sticky: afinidade.get(e.prefixo) ?? false,
          })),
        });
        await criarCombo(dados, ator);
        resultado.combos.push(combo.id);
      } catch (erro) {
        resultado.falhas.push(`Combo ${combo.id}: ${(erro as Error).message}`);
      }
    }
  }

  if (escolha.gerarChave && podeCriarChave && resultado.contas.length) {
    const prefixos = [...new Set(escolhidas.map((c) => c.prefixo!))];
    const dados = esquemaFormularioDaChave.parse({
      nome: 'Importada do 9router',
      responsavel: ator.nome,
      escopo: { providers: Object.fromEntries(prefixos.map((p) => [p, { mode: 'all' }])) },
      modelos: { combos: resultado.combos },
      limites: {},
      seguranca: { ips: [], origins: [] },
      expiraEmDias: 0,
    });
    const chave = await criarChave(dados, ator);
    resultado.chave = { nome: dados.nome, valor: chave.valor };
  }

  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'importacao.9router',
    alvo: '9router',
    detalhe: `${resultado.contas.length} conta(s), ${resultado.combos.length} combo(s)`,
    ip: ator.ip,
    depois: { versao: fonte.versao, provedoresNovos: resultado.provedoresNovos, contas: resultado.contas, combos: resultado.combos, chaveNova: Boolean(resultado.chave) },
  });
  return resultado;
}

