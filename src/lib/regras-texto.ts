// Como uma regra do motor se lê, num idioma: rótulo de cada campo, operador e ação, e o valor formatado. Fonte única do
// cartão e do editor da tela de Regras (a forma da regra mora em `src/engine/regras.ts`; o texto, em
// `src/i18n/pt/regras-texto.ts`).
import type { Acao, Condicao } from '@/engine/regras';
import type { Idioma } from '@/i18n/idioma';
import type { TextosDaRegra } from '@/i18n/pt/regras-texto';
import { textosDaRegra } from '@/i18n/regras-texto';
import { formatoDe } from './formato';

export type Campo = Condicao['campo'];
export type Operador = keyof TextosDaRegra['operadores'];
export type Capacidade = keyof TextosDaRegra['capacidades'];

export const OPERADORES_DO_CAMPO: Record<Campo, Operador[]> = {
  client: ['contains', 'matches'],
  model: ['eq', 'matches'],
  endpoint: ['eq'],
  input_tokens: ['gt', 'lt'],
  has_images: ['is'],
  has_audio: ['is'],
  has_video: ['is'],
  has_file: ['is'],
  time: ['between'],
  key: ['in'],
  key_budget: ['gt'],
};

function criar(idioma: Idioma) {
  const t = textosDaRegra[idioma];
  const { tokens } = formatoDe(idioma);

  /** O valor da condição como se lê no cartão (`nomes` traduz id de chave em nome). */
  function valorDaCondicao(c: Condicao, nomes: Map<string, string> = new Map()): string {
    switch (c.campo) {
      case 'client':
      case 'model':
      case 'endpoint':
        return c.valor;
      case 'input_tokens':
        return tokens(c.valor);
      case 'has_images':
      case 'has_audio':
      case 'has_video':
      case 'has_file':
        return c.valor ? t.sim : t.nao;
      case 'time': {
        const todos = c.valor.dias.length === 7;
        return `${c.valor.de}–${c.valor.ate}${todos ? '' : ` (${[...c.valor.dias].sort().map((d) => t.dias[d]).join(', ')})`}`;
      }
      case 'key':
        return c.valor.map((id) => nomes.get(id) ?? t.chaveRemovida).join(', ');
      case 'key_budget':
        return `${c.valor}%`;
    }
  }

  function valorDaAcao(a: Acao): string {
    if (a.tipo === 'route') return a.para;
    if (a.tipo === 'prefer') return a.seletor.join(', ');
    const capacidades: Record<string, string> = t.capacidades;
    const contexto = a.contextoMinimo === null ? '' : a.contextoMinimo === 'pedido' ? t.contextoDoPedido : t.contextoMinimo(tokens(a.contextoMinimo));
    const partes = [a.capacidades.map((c) => capacidades[c] ?? c).join(', '), contexto].filter(Boolean);
    return partes.length ? t.juntar(partes) : t.nada;
  }

  return { CAMPOS: t.campos, OPERADORES: t.operadores, ACOES: t.acoes, CAPACIDADES_DA_REGRA: t.capacidades, DIAS: t.dias, valorDaCondicao, valorDaAcao };
}

export type TextoDeRegra = ReturnType<typeof criar>;
const prontos = new Map<Idioma, TextoDeRegra>();

/** O texto das regras de um idioma (montado uma vez). */
export function textoDeRegraDe(idioma: Idioma): TextoDeRegra {
  let t = prontos.get(idioma);
  if (!t) prontos.set(idioma, (t = criar(idioma)));
  return t;
}
