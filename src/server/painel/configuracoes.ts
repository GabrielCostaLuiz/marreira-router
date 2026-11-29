// Configurações da instância no painel: fuso, retenção do registro, trava do login e os padrões de roteamento. Tudo mora
// em `Settings.data` (forma em `esquemaConfiguracao`, do motor); gravar mescla só a parte editada, audita antes/depois e
// invalida a foto do proxy (o executor lê os padrões dela). Só aparece aqui o que tem efeito de verdade.
import { z } from 'zod';
import { esquemaConfiguracao, esquemaEstrategia, esquemaTempoLimiteS, type Configuracao, type PoliticaDaInstancia } from '@/engine/esquemas';
import { IDIOMAS, type Idioma } from '@/i18n/idioma';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { Recusa, type Ator } from './acao';
import { regra } from './validacao';

export function fusoValido(fuso: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: fuso });
    return true;
  } catch {
    return false;
  }
}

export const esquemaGeral = z.object({
  idioma: z.enum(IDIOMAS, regra('idiomaDesconhecido')),
  fuso: z.string().trim().min(1).refine(fusoValido, regra('fusoDesconhecido')),
  // Mínimo de 7: a Visão geral mostra 7 dias e leria um buraco com menos.
  retencaoDias: z.number().int(regra('diasInteiros')).min(7, regra('entreDias', { min: 7, max: 365 })).max(365, regra('entreDias', { min: 7, max: 365 })),
  travaApos: z.number().int().min(3, regra('entreSenhas', { min: 3, max: 20 })).max(20, regra('entreSenhas', { min: 3, max: 20 })),
});
export type Geral = z.infer<typeof esquemaGeral>;

export const esquemaPadroes = z.object({
  estrategia: esquemaEstrategia,
  timeoutS: esquemaTempoLimiteS,
  esperaMaximaMin: z.number().int().min(1, regra('entreMinutos', { min: 1, max: 10_080 })).max(10_080, regra('entreMinutos', { min: 1, max: 10_080 })),
  keepAliveS: z.number().int().min(5, regra('entreSegundos', { min: 5, max: 120 })).max(120, regra('entreSegundos', { min: 5, max: 120 })),
});
export type Padroes = z.infer<typeof esquemaPadroes>;

async function ler(): Promise<{ config: Configuracao }> {
  const linha = await db().settings.findUnique({ where: { id: 1 } });
  const bruto = linha?.data && typeof linha.data === 'object' && !Array.isArray(linha.data) ? (linha.data as Record<string, unknown>) : {};
  const lida = esquemaConfiguracao.safeParse(bruto);
  // Coluna fora da forma (edição manual no banco): recusar em vez de sobrescrever às cegas o que não entendemos.
  if (!lida.success) throw new Recusa('configuracaoIlegivel');
  return { config: lida.data };
}

async function gravar(config: Configuracao): Promise<void> {
  const data = esquemaConfiguracao.parse(config);
  await db().settings.upsert({ where: { id: 1 }, create: { id: 1, data }, update: { data } });
  invalidarFoto();
}

const geralDe = (c: Configuracao): Geral => ({ idioma: c.prefs.idioma, fuso: c.prefs.tz, retencaoDias: c.security.retentionDays, travaApos: c.security.lockoutAfter });
const padroesDe = (c: Configuracao): Padroes => ({ estrategia: c.defaults.strategy, timeoutS: c.defaults.timeoutS, esperaMaximaMin: c.defaults.cooldownMaxMin, keepAliveS: c.defaults.keepAliveS });

export async function salvarGeral(d: Geral, ator: Ator): Promise<void> {
  const { config } = await ler();
  const antes = geralDe(config);
  await gravar({ ...config, prefs: { ...config.prefs, tz: d.fuso, idioma: d.idioma }, security: { ...config.security, retentionDays: d.retencaoDias, lockoutAfter: d.travaApos } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'configuracoes.gerais', alvo: 'instancia', ip: ator.ip, antes, depois: d });
}

/** Idioma e fuso da instância, fora do formulário: gravados no primeiro acesso com os de quem a criou. */
export async function definirPreferenciasDaInstancia({ idioma, fuso }: { idioma: Idioma; fuso?: string | null }): Promise<void> {
  const { config } = await ler();
  await gravar({ ...config, prefs: { ...config.prefs, idioma, ...(fuso && fusoValido(fuso) ? { tz: fuso } : {}) } });
}

export async function salvarPadroes(d: Padroes, ator: Ator): Promise<void> {
  const { config } = await ler();
  const antes = padroesDe(config);
  await gravar({ ...config, defaults: { ...config.defaults, strategy: d.estrategia, timeoutS: d.timeoutS, cooldownMaxMin: d.esperaMaximaMin, keepAliveS: d.keepAliveS } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'configuracoes.padroes', alvo: 'instancia', ip: ator.ip, antes, depois: d });
}

/** A política do compressor que vale para quem não tem a própria. */
export async function salvarCompressao(d: PoliticaDaInstancia, ator: Ator): Promise<void> {
  const { config } = await ler();
  await gravar({ ...config, compressao: d });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'configuracoes.compressao', alvo: 'instancia', ip: ator.ip, antes: config.compressao, depois: d });
}

// ─── Leitura para a tela ────────────────────────────────────────────────────────────────────────────────────────

/** Fusos para escolher: os do Brasil primeiro, depois todos os que o Node conhece. */
export function fusosDisponiveis(): { brasil: string[]; todos: string[] } {
  const todos = Intl.supportedValuesOf('timeZone');
  const brasil = ['America/Manaus', 'America/Sao_Paulo', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Bahia', 'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Rio_Branco', 'America/Noronha'].filter((f) => todos.includes(f));
  return { brasil, todos: ['UTC', ...todos.filter((f) => !brasil.includes(f) && f !== 'UTC')] };
}

export async function dadosDasConfiguracoes() {
  const { config } = await ler();
  const [versao] = await db().$queryRaw<Array<{ v: string }>>`SELECT current_setting('server_version') AS v`;
  return {
    geral: geralDe(config),
    padroes: padroesDe(config),
    fusos: fusosDisponiveis(),
    postgres: versao?.v.split(' ')[0] ?? '?',
  };
}
