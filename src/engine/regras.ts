// Regras: condições avaliadas em ordem, ANTES do combo. Todas as condições de uma regra precisam valer (E).
// Ações: trocar a rota (só a primeira regra de rota que casar vale), exigir capacidade/contexto (acumulam) e preferir
// contas (acumulam, só reordenam). Formas em Zod (fonte única, também validam a coluna `Rule.conditions/action`).
import { z } from 'zod';
import { casaCuringa } from './pedido';

const texto = z.string().trim().min(1);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora no formato HH:MM');

export const esquemaCondicao = z.discriminatedUnion('campo', [
  z.object({ campo: z.literal('client'), op: z.enum(['contains', 'matches']), valor: texto }),
  z.object({ campo: z.literal('model'), op: z.enum(['eq', 'matches']), valor: texto }),
  z.object({ campo: z.literal('endpoint'), op: z.literal('eq'), valor: texto }),
  z.object({ campo: z.literal('input_tokens'), op: z.enum(['gt', 'lt']), valor: z.number().int().min(0) }),
  z.object({ campo: z.literal('has_images'), op: z.literal('is'), valor: z.boolean() }),
  z.object({ campo: z.literal('has_audio'), op: z.literal('is'), valor: z.boolean() }),
  z.object({ campo: z.literal('has_video'), op: z.literal('is'), valor: z.boolean() }),
  /** Arquivo reconhecido como documento/PDF pelo endpoint compatível com OpenAI. */
  z.object({ campo: z.literal('has_file'), op: z.literal('is'), valor: z.boolean() }),
  z.object({
    campo: z.literal('time'),
    op: z.literal('between'),
    /** Dias da semana: 0 = domingo … 6 = sábado. Faixa que vira a meia-noite (22:00–06:00) também vale. */
    valor: z.object({ de: hora, ate: hora, dias: z.array(z.number().int().min(0).max(6)).min(1).default([0, 1, 2, 3, 4, 5, 6]) }),
  }),
  z.object({ campo: z.literal('key'), op: z.literal('in'), valor: z.array(texto).min(1) }),
  /** Percentual já gasto do orçamento MENSAL da chave. Chave sem orçamento mensal nunca casa. */
  z.object({ campo: z.literal('key_budget'), op: z.literal('gt'), valor: z.number().min(0).max(1000) }),
]);
export type Condicao = z.infer<typeof esquemaCondicao>;

export const esquemaAcao = z.discriminatedUnion('tipo', [
  /** Troca o modelo pedido (combo, modelo virtual, `provedor/modelo` ou modelo). */
  z.object({ tipo: z.literal('route'), para: texto }),
  /** Só candidatas cujo modelo tenha as capacidades e o contexto exigidos (`pedido` = os tokens de entrada). */
  z.object({
    tipo: z.literal('filter'),
    capacidades: z.array(texto).default([]),
    contextoMinimo: z.union([z.literal('pedido'), z.number().int().positive()]).nullable().default(null),
  }),
  /** Contas que casam com o seletor vão para a frente, sem excluir as outras. */
  z.object({ tipo: z.literal('prefer'), seletor: z.array(texto).min(1) }),
]);
export type Acao = z.infer<typeof esquemaAcao>;

export const esquemaCondicoes = z.array(esquemaCondicao).min(1);

export type Regra = { id: string; nome: string; ativa: boolean; condicoes: Condicao[]; acao: Acao };

export type ContextoDaRegra = {
  userAgent: string;
  modelo: string;
  endpoint: string;
  tokensDeEntrada: number;
  temImagem: boolean;
  temAudio: boolean;
  temVideo: boolean;
  temArquivo: boolean;
  chaveId: string;
  /** % do orçamento mensal gasto; null quando a chave não tem orçamento mensal. */
  orcamentoGastoPct: number | null;
  agora: number;
  fuso: string;
};

function minutosEDiaNoFuso(instante: number, fuso: string): { minutos: number; dia: number } {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date(instante));
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const dias = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return { minutos: Number(valor('hour')) * 60 + Number(valor('minute')), dia: dias.indexOf(valor('weekday')) };
}

const emMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function condicaoVale(condicao: Condicao, ctx: ContextoDaRegra): boolean {
  switch (condicao.campo) {
    case 'client':
      return condicao.op === 'contains' ? ctx.userAgent.toLowerCase().includes(condicao.valor.toLowerCase()) : casaCuringa(condicao.valor, ctx.userAgent);
    case 'model':
      return condicao.op === 'eq' ? ctx.modelo === condicao.valor : casaCuringa(condicao.valor, ctx.modelo);
    case 'endpoint':
      return ctx.endpoint === condicao.valor;
    case 'input_tokens':
      return condicao.op === 'gt' ? ctx.tokensDeEntrada > condicao.valor : ctx.tokensDeEntrada < condicao.valor;
    case 'has_images':
      return ctx.temImagem === condicao.valor;
    case 'has_audio':
      return ctx.temAudio === condicao.valor;
    case 'has_video':
      return ctx.temVideo === condicao.valor;
    case 'has_file':
      return ctx.temArquivo === condicao.valor;
    case 'time': {
      const { minutos, dia } = minutosEDiaNoFuso(ctx.agora, ctx.fuso);
      if (!condicao.valor.dias.includes(dia)) return false;
      const de = emMinutos(condicao.valor.de);
      const ate = emMinutos(condicao.valor.ate);
      return de <= ate ? minutos >= de && minutos < ate : minutos >= de || minutos < ate;
    }
    case 'key':
      return condicao.valor.includes(ctx.chaveId);
    case 'key_budget':
      return ctx.orcamentoGastoPct !== null && ctx.orcamentoGastoPct > condicao.valor;
  }
}

/** Regras ativas cujas condições valem, na ordem em que aparecem. */
export function regrasQueCasam(regras: Regra[], ctx: ContextoDaRegra): Regra[] {
  return regras.filter((r) => r.ativa && r.condicoes.length > 0 && r.condicoes.every((c) => condicaoVale(c, ctx)));
}
