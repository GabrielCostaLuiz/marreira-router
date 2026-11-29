// Formas (Zod) das colunas Json do banco e dos catálogos fixos do roteamento: FONTE ÚNICA, usada pelo motor de
// roteamento (puro) e pelo servidor (validação ao gravar e ao ler). Qualquer tela ou rota que enumere estratégias,
// portões de avanço ou modos de escopo lê daqui. Origem: `js/data/registry.js` e `js/data/seed.js` do protótipo.
import { z } from 'zod';
import { IDIOMA_PADRAO, IDIOMAS } from '@/i18n/idioma';
import { TEMPO_LIMITE_S } from './limites';

const FAIXA_DO_TEMPO_LIMITE = `tempo limite entre ${TEMPO_LIMITE_S.min} e ${TEMPO_LIMITE_S.max} s`;
/** O tempo limite de uma chamada, onde quer que seja gravado (instância, provedor, estágio de combo). */
export const esquemaTempoLimiteS = z.number().int().min(TEMPO_LIMITE_S.min, FAIXA_DO_TEMPO_LIMITE).max(TEMPO_LIMITE_S.max, FAIXA_DO_TEMPO_LIMITE);

/** Estratégias de escolha de conta. Os valores são os que o cliente usa no cabeçalho `X-MR-Strategy`. */
export const ESTRATEGIAS = ['quota', 'priority', 'round-robin', 'weighted', 'least-used', 'latency', 'cost', 'random'] as const;
export const esquemaEstrategia = z.enum(ESTRATEGIAS);
export type Estrategia = z.infer<typeof esquemaEstrategia>;

/** Quando um estágio de combo desiste e passa ao próximo. */
export const PORTOES_DE_AVANCO = ['quota', '5xx', 'timeout', 'context', 'budget', 'auth'] as const;
export const esquemaPortaoDeAvanco = z.enum(PORTOES_DE_AVANCO);
export type PortaoDeAvanco = z.infer<typeof esquemaPortaoDeAvanco>;

const idNaoVazio = z.string().trim().min(1);

/** Alvo de um estágio de combo ou de um modelo virtual: um pool, contas escolhidas ou todas as contas de um provedor. */
export const esquemaAlvo = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pool'), id: idNaoVazio }),
  z.object({ type: z.literal('accounts'), ids: z.array(idNaoVazio).min(1) }),
  z.object({ type: z.literal('provider'), id: idNaoVazio }),
]);
export type Alvo = z.infer<typeof esquemaAlvo>;

/** Modelo virtual pode apontar também para um combo inteiro. */
export const esquemaAlvoDoModeloVirtual = z.union([esquemaAlvo, z.object({ type: z.literal('combo'), id: idNaoVazio })]);
export const esquemaAlvosDoModeloVirtual = z.array(esquemaAlvoDoModeloVirtual).min(1);
export type AlvoDoModeloVirtual = z.infer<typeof esquemaAlvoDoModeloVirtual>;

/** Escopo de uma chave dentro de um provedor: nenhuma conta (ausente), todas, escolhidas ou por etiqueta. */
export const esquemaEscopoNoProvedor = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('all') }),
  z.object({ mode: z.literal('selected'), accounts: z.array(idNaoVazio).min(1) }),
  z.object({ mode: z.literal('tag'), tag: idNaoVazio }),
]);

export const esquemaEscopoDaChave = z.object({
  /** Provedor (id) → quais contas dele a chave alcança. Provedor ausente = nenhuma conta dele. */
  providers: z.record(z.string(), esquemaEscopoNoProvedor).default({}),
  /** Pools inteiros liberados (todas as contas membro). */
  pools: z.array(idNaoVazio).default([]),
  /** O cliente pode escolher contas na chamada (`@conta` no modelo ou `X-MR-Accounts`), sempre dentro do escopo. */
  clientSelect: z.boolean().default(false),
  /** Conta nova de um provedor em modo "all" entra sozinha no escopo. */
  autoNew: z.boolean().default(true),
});
export type EscopoDaChave = z.infer<typeof esquemaEscopoDaChave>;

export const esquemaModelosDaChave = z.object({
  /** all = qualquer modelo; list = só os da lista; pattern = a lista tem curingas (`gpt-*`). */
  mode: z.enum(['all', 'list', 'pattern']).default('all'),
  list: z.array(idNaoVazio).default([]),
  combos: z.array(idNaoVazio).default([]),
  /** Modelo ou combo fixo: qualquer pedido é trocado por este. */
  forced: idNaoVazio.nullable().default(null),
});
export type ModelosDaChave = z.infer<typeof esquemaModelosDaChave>;

const inteiroNaoNegativo = z.number().int().min(0);
const dolares = z.number().min(0);

/** Coluna `Account.modelCooldowns`: modelo → até quando (ms) e o erro que a pôs em espera. */
export const esquemaEsperasPorModelo = z.record(idNaoVazio, z.object({ ate: inteiroNaoNegativo, erro: z.string() }));

export const esquemaLimitesDaChave = z.object({
  /** Requisições por minuto (0 = sem limite). */
  rpm: inteiroNaoNegativo.default(0),
  /** Tokens por minuto (0 = sem limite). */
  tpm: inteiroNaoNegativo.default(0),
  /** Requisições simultâneas (0 = sem limite). */
  conc: inteiroNaoNegativo.default(0),
  /** Teto em US$ por dia e por mês. null = sem teto; 0 = só rotas sem custo por uso (assinatura, grátis, local). */
  budgetDayUsd: dolares.nullable().default(null),
  budgetMonthUsd: dolares.nullable().default(null),
  /** No teto: bloquear (402) ou rebaixar para rotas sem custo. */
  onBudget: z.enum(['block', 'downgrade']).default('block'),
});
export type LimitesDaChave = z.infer<typeof esquemaLimitesDaChave>;

// Só entra aqui o que o proxy LÊ. Saíram em 29/11/2026 `origins`, `pii`, `guard` e `logBodies` (e, da configuração,
// `sessionHours`, `cors` e `panelIps`): vieram do protótipo, nenhuma tela mostrava e nenhum código lia. Uma opção de
// segurança que existe no esquema e não faz nada é pior que não existir: quem lê o banco acha que está protegido. O que
// já estiver gravado com essas chaves é ignorado na leitura e some na próxima gravação.
export const esquemaSegurancaDaChave = z.object({
  /** CIDRs permitidos (vazio = qualquer IP). */
  ips: z.array(idNaoVazio).default([]),
  /**
   * Diagnóstico pela API: `X-MR-Dry-Run` (o plano) e `X-MR-Explain` (o rastro). Desligado por padrão: o rastro traz
   * nome de conta e a mensagem crua do provedor, que um app de terceiro não precisa ver.
   */
  diagnostico: z.boolean().default(false),
  /**
   * API nativa do ElevenLabs (`/v1/elevenlabs/*`). `desligado` (padrão) recusa; `gerar` libera leitura (GET) e os
   * endpoints de geração (fala, transcrição, efeitos, música…); `tudo` libera qualquer chamada, inclusive clonar e
   * apagar vozes, dublagem e agentes, que mexem na conta do ElevenLabs.
   */
  elevenlabs: z.enum(['desligado', 'gerar', 'tudo']).default('desligado'),
});
export type SegurancaDaChave = z.infer<typeof esquemaSegurancaDaChave>;
export type NivelElevenLabs = SegurancaDaChave['elevenlabs'];

/** Configuração do provedor (coluna `Provider.config`). */
export const esquemaConfigDoProvedor = z.object({
  /** Endereço de compatível com OpenAI/Anthropic, servidor local (Ollama, LM Studio) ou proxy próprio. */
  baseUrl: z.url().optional(),
  /** Cabeçalhos extras enviados ao upstream. */
  headers: z.record(z.string(), z.string()).default({}),
  /** Raciocínio forçado pelo provedor: auto (o do cliente), on/off ou um nível. */
  thinking: z.enum(['auto', 'on', 'off', 'none', 'low', 'medium', 'high']).default('auto'),
});
export type ConfigDoProvedor = z.infer<typeof esquemaConfigDoProvedor>;

/** Configuração geral da instância (coluna `Settings.data`). Todo campo tem padrão: um `{}` já é válido. */
export const esquemaConfiguracao = z.object({
  defaults: z
    .object({
      strategy: esquemaEstrategia.default('quota'),
      timeoutS: esquemaTempoLimiteS.default(90),
      retries: z.number().int().min(0).max(5).default(1),
      backoffBaseS: z.number().int().min(0).max(60).default(3),
      cooldownMaxMin: z.number().int().min(1).max(10_080).default(30),
      /** Intervalo do keep-alive no stream (s): evita o watchdog de inatividade do cliente em raciocínio longo. */
      keepAliveS: z.number().int().min(5).max(120).default(15),
    })
    .prefault({}),
  security: z
    .object({
      lockoutAfter: z.number().int().min(3).max(20).default(5),
      retentionDays: z.number().int().min(1).max(365).default(14),
    })
    .prefault({}),
  prefs: z
    .object({
      tz: z.string().default('America/Manaus'),
      /**
       * Idioma da instância: vale para quem chega sem escolha e sem navegador que diga, e para o que é escrito sem ninguém
       * olhando (rastro e auditoria gravados, erros de `/v1`). Cada pessoa troca o próprio no menu da conta.
       */
      idioma: z.enum(IDIOMAS).default(IDIOMA_PADRAO),
    })
    .prefault({}),
});
export type Configuracao = z.infer<typeof esquemaConfiguracao>;
