// O compressor: troca o texto de saídas de ferramenta por um menor, antes de o pedido ir ao motor.
//
// Princípios (o teste `index.test.ts` cobra cada um):
//   1. Determinístico por bloco: o texto novo depende só do bloco (e, na cópia, dos anteriores). Mesmo bloco, mesmos
//      bytes em todo turno, e o prefixo em cache do provedor continua valendo.
//   2. Só troca texto: nunca cria, remove, funde nem move bloco ou mensagem.
//   3. Não toca no que o agente vai editar: leitura de arquivo passa como veio (`leitura.ts`).
//   4. Falha aberta: exceção numa etapa deixa o bloco como estava, e nada devolve bloco maior.
import type { PerfilDeCompressao } from '@/engine/esquemas';
import { logDaArea } from '@/lib/log';
import { medirCorpo } from '../tamanho';
import { lerBlocos, type Bloco, type Edicao } from './blocos';
import { copiasDe, podeApontar, ponteiro } from './dedupe';
import { BLOCO_MAXIMO_SEM_PERDA, ETAPAS, VERSAO, type Etapa } from './etapas';
import { chaveDoBloco, guardarNoCache, lerDoCache, type BlocoComprimido } from './lru';

export { aplicarEdicoes, copiaDasMensagens, type Edicao } from './blocos';

const log = logDaArea('compressao');

/** Bloco menor que isto não paga o trabalho. */
export const BLOCO_MINIMO = 500;

/** O que cada perfil faz, na ordem. O dedupe vale em todos. */
export const ETAPAS_DO_PERFIL: Record<PerfilDeCompressao, Etapa[]> = {
  seguro: ['ansi', 'json', 'linhas'],
  equilibrado: ['ansi', 'json', 'linhas', 'resumo'],
  agressivo: ['ansi', 'json', 'linhas', 'resumo', 'corte'],
};
const COM_PERDA: readonly Etapa[] = ['resumo', 'corte'];

export type ResultadoDaCompressao = {
  edicoes: Edicao[];
  /** Caracteres de texto do pedido inteiro (sem imagem), antes e depois das trocas. */
  antes: number;
  depois: number;
  /** Etapa (ou `copia`) → blocos em que acertou e caracteres que tirou. */
  etapas: Record<string, { blocos: number; caracteres: number }>;
  ms: number;
};

function comprimirBloco(bloco: Bloco, perfil: PerfilDeCompressao): BlocoComprimido {
  if (bloco.intocavel || bloco.texto.length > BLOCO_MAXIMO_SEM_PERDA) return null;
  const chave = chaveDoBloco(`${VERSAO}|${perfil}|${bloco.erro ? 'erro' : ''}`, bloco.texto);
  const emCache = lerDoCache(chave);
  if (emCache !== undefined) return emCache;
  let texto = bloco.texto;
  const etapas: Array<[Etapa, number]> = [];
  for (const etapa of ETAPAS_DO_PERFIL[perfil]) {
    if (bloco.erro && COM_PERDA.includes(etapa)) continue;
    try {
      const novo = ETAPAS[etapa](texto);
      if (novo === null || novo === '' || novo.length >= texto.length) continue;
      etapas.push([etapa, texto.length - novo.length]);
      texto = novo;
    } catch (e) {
      log.warn({ etapa, erro: (e as Error).message }, 'etapa do compressor falhou: o bloco segue sem ela');
    }
  }
  const resultado: BlocoComprimido = etapas.length ? { texto, etapas } : null;
  guardarNoCache(chave, resultado);
  return resultado;
}

/**
 * As trocas que um perfil faz neste corpo, e a conta delas. O corpo não é tocado: ver `aplicarEdicoes`. `caracteres`:
 * os de texto do corpo, quando quem chama já os contou.
 */
export function comprimirCorpo(corpo: Record<string, unknown>, formato: string, perfil: PerfilDeCompressao, caracteres?: number): ResultadoDaCompressao {
  const inicio = performance.now();
  const edicoes: Edicao[] = [];
  const etapas: ResultadoDaCompressao['etapas'] = {};
  const anotar = (etapa: string, caracteres: number) => {
    const e = (etapas[etapa] ??= { blocos: 0, caracteres: 0 });
    e.blocos += 1;
    e.caracteres += caracteres;
  };
  let antes = caracteres ?? 0;
  let tirados = 0;
  try {
    antes = caracteres ?? medirCorpo(corpo).caracteres;
    const blocos = lerBlocos(corpo, formato);
    const copias = podeApontar(corpo) ? copiasDe(blocos, BLOCO_MINIMO) : [];
    for (const [i, bloco] of blocos.entries()) {
      if (bloco.texto.length < BLOCO_MINIMO) continue;
      const primeiro = copias[i];
      const novo = primeiro ? { texto: ponteiro(primeiro), etapas: [['copia', 0]] as Array<[string, number]> } : comprimirBloco(bloco, perfil);
      if (!novo) continue;
      const ganho = bloco.texto.length - novo.texto.length;
      if (primeiro) anotar('copia', ganho);
      else for (const [etapa, caracteres] of novo.etapas) anotar(etapa, caracteres);
      edicoes.push({ caminho: bloco.caminho, de: bloco.texto, para: novo.texto });
      tirados += ganho;
    }
  } catch (e) {
    log.warn({ erro: (e as Error).message }, 'o compressor falhou: o pedido segue como veio');
    return { edicoes: [], antes, depois: antes, etapas: {}, ms: performance.now() - inicio };
  }
  return { edicoes, antes, depois: antes - tirados, etapas, ms: performance.now() - inicio };
}
