// Configurações da instância no painel: fuso, retenção do registro, trava do login e os padrões de roteamento. Tudo mora
// em `Settings.data` (forma em `esquemaConfiguracao`, do motor); gravar mescla só a parte editada, audita antes/depois e
// invalida a foto do proxy (o executor lê os padrões dela). Só aparece aqui o que tem efeito de verdade.
import { z } from 'zod';
import { esquemaConfiguracao, esquemaEstrategia, esquemaTempoLimiteS, type Configuracao } from '@/engine/esquemas';
import { IDIOMAS, type Idioma } from '@/i18n/idioma';
import { auditar } from '@/server/auditoria';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import { Recusa, type Ator } from './acao';

export function fusoValido(fuso: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: fuso });
    return true;
  } catch {
    return false;
  }
}

export const esquemaGeral = z.object({
  idioma: z.enum(IDIOMAS, 'idioma desconhecido'),
  fuso: z.string().trim().min(1).refine(fusoValido, 'fuso horário desconhecido'),
  // Mínimo de 7: a Visão geral mostra 7 dias e leria um buraco com menos.
  retencaoDias: z.number().int('retenção em dias inteiros').min(7, 'retenção entre 7 e 365 dias').max(365, 'retenção entre 7 e 365 dias'),
  travaApos: z.number().int().min(3, 'travar entre 3 e 20 senhas erradas').max(20, 'travar entre 3 e 20 senhas erradas'),
});
export type Geral = z.infer<typeof esquemaGeral>;

export const esquemaPadroes = z.object({
  estrategia: esquemaEstrategia,
  timeoutS: esquemaTempoLimiteS,
  esperaMaximaMin: z.number().int().min(1, 'espera máxima entre 1 e 10080 min').max(10_080, 'espera máxima entre 1 e 10080 min'),
  keepAliveS: z.number().int().min(5, 'keep-alive entre 5 e 120 s').max(120, 'keep-alive entre 5 e 120 s'),
});
export type Padroes = z.infer<typeof esquemaPadroes>;

async function ler(): Promise<{ config: Configuracao }> {
  const linha = await db().settings.findUnique({ where: { id: 1 } });
  const bruto = linha?.data && typeof linha.data === 'object' && !Array.isArray(linha.data) ? (linha.data as Record<string, unknown>) : {};
  const lida = esquemaConfiguracao.safeParse(bruto);
  // Coluna fora da forma (edição manual no banco): recusar em vez de sobrescrever às cegas o que não entendemos.
  if (!lida.success) throw new Recusa('A configuração gravada no banco está fora da forma esperada. Corrija a linha Settings antes de salvar pelo painel.', 'Configuração ilegível');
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

/** O idioma da instância, fora do formulário: gravado no primeiro acesso com o de quem a criou. */
export async function definirIdiomaDaInstancia(idioma: Idioma): Promise<void> {
  const { config } = await ler();
  await gravar({ ...config, prefs: { ...config.prefs, idioma } });
}

export async function salvarPadroes(d: Padroes, ator: Ator): Promise<void> {
  const { config } = await ler();
  const antes = padroesDe(config);
  await gravar({ ...config, defaults: { ...config.defaults, strategy: d.estrategia, timeoutS: d.timeoutS, cooldownMaxMin: d.esperaMaximaMin, keepAliveS: d.keepAliveS } });
  await auditar({ atorId: ator.id, atorNome: ator.nome, acao: 'configuracoes.padroes', alvo: 'instancia', ip: ator.ip, antes, depois: d });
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
