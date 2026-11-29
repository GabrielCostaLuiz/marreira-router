// Quanto o compressor economizou de verdade num pedido. Os tokens saem da proporção que o PROVEDOR relatou (tokens de
// entrada ÷ caracteres enviados), e o dinheiro, do que a entrada custou: com quase tudo lido do cache, o caractere
// economizado também custaria a tarifa do cache. Sem uso relatado, fica a estimativa, marcada.
import type { PoliticaEfetiva } from '@/engine/compressao';
import type { CompressaoDoPedido } from '@/engine/esquemas';
import type { Modelo } from '@/engine/tipos';
import { custoDaEntrada, type UsoCobrado } from '../pedido-http';
import type { ResultadoDaCompressao } from './index';

export type CompressaoDaTentativa = { politica: PoliticaEfetiva; resultado: ResultadoDaCompressao | null };

/** O que vai ao registro. Null = nada ligado neste pedido. */
export function compressaoParaORegistro(c: CompressaoDaTentativa | null, uso: (UsoCobrado & { estimado: boolean }) | null, modelo: Modelo | undefined): CompressaoDoPedido | null {
  if (!c || (c.politica.modo === 'desligado' && c.politica.concisa === 'desligada')) return null;
  const { politica, resultado: r } = c;
  const base = { modo: politica.modo, perfil: politica.perfil, concisa: politica.concisa, origem: politica.origem };
  if (!r) return { ...base, antes: 0, depois: 0, etapas: {}, ms: 0, tokens: null, usd: null, estimado: false };
  const tirados = r.antes - r.depois;
  const enviados = politica.modo === 'aplicar' ? r.depois : r.antes;
  const medido = uso !== null && !uso.estimado && uso.entrada > 0 && enviados > 0;
  const tokens = Math.round(medido ? (tirados * uso.entrada) / enviados : tirados / 4);
  const usd = medido && modelo ? Math.round((custoDaEntrada(uso, modelo) / uso.entrada) * tokens * 1e6) / 1e6 : null;
  return { ...base, antes: r.antes, depois: r.depois, etapas: r.etapas, ms: Math.round(r.ms * 10) / 10, tokens, usd, estimado: !medido };
}
