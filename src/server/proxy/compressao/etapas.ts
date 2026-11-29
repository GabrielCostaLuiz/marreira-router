// As etapas do compressor. Cada uma recebe o texto de UM bloco e devolve o texto novo, ou null quando não há o que fazer.
// Dependem só do texto: nada de relógio, idade da mensagem ou do que vem depois. É o que faz o mesmo bloco sair com os
// mesmos bytes em todo turno, e o prefixo em cache do provedor continuar valendo.
//
// As marcas que elas deixam são lidas pelo MODELO, não por gente: ficam em inglês e não mudam com o idioma da instância
// (mudar o idioma refaria o cache de toda sessão aberta).
import { cortarOMeio, resumirSaida } from '@/upstream/rtk';

/** Mudou o resultado de qualquer etapa? Suba: é parte da chave do cache. Refaz o cache de prompt das sessões uma vez. */
export const VERSAO = 1;

/** Bloco acima disto passa sem mexer (o corte é pelo tamanho, que é do bloco, e não por tempo). */
export const BLOCO_MAXIMO_SEM_PERDA = 2 * 1024 * 1024;

/** Sem perda: nenhuma informação some. */
export type EtapaSemPerda = 'ansi' | 'json' | 'linhas';
/** Com perda: resume ou corta. */
export type EtapaComPerda = 'resumo' | 'corte';
export type Etapa = EtapaSemPerda | EtapaComPerda;

const SEQUENCIAS = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\](?!8;)[^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][A-Z0-9]|\x1b[=>78cDEHMNOZ]/g;
/** Um quadro de barra de progresso ou de "girando". O quadro seguinte o apaga na tela. */
const QUADRO = /\d{1,3}(?:[.,]\d+)?\s?%|\d+\s?\/\s?\d+|[#=>━█▏▎▍▌▋▊▉░▒▓]{3,}|^\s*[⠀-⣿|/\\-](?:\s|$)/;

/**
 * Cores e controles do terminal, e os quadros de uma barra redesenhada com `\r` (fica o último, que é o que se vê). Só
 * quando TODO quadro descartado parece progresso: `\r` sozinho também é quebra de linha em arquivo antigo.
 */
export function semAnsi(texto: string): string | null {
  const limpo = texto.includes('\x1b') ? texto.replace(SEQUENCIAS, '') : texto;
  if (!limpo.includes('\r')) return limpo === texto ? null : limpo;
  const saida = limpo
    .split('\n')
    .map((linha) => {
      const fimCr = linha.endsWith('\r') ? '\r' : '';
      const miolo = fimCr ? linha.slice(0, -1) : linha;
      if (!miolo.includes('\r')) return linha;
      const quadros = miolo.split('\r');
      const ultimo = quadros.findLast((q) => q.trim() !== '') ?? '';
      const descartados = quadros.filter((q) => q !== ultimo && q.trim() !== '');
      return descartados.every((q) => QUADRO.test(q)) ? ultimo + fimCr : linha;
    })
    .join('\n');
  return saida === texto ? null : saida;
}

/**
 * JSON sem os espaços entre os elementos. Confere que é JSON válido e depois VARRE os caracteres, em vez de interpretar e
 * reescrever: `12345678901234567890`, `1.0`, `1e400` e chave repetida sairiam diferentes.
 */
export function jsonMinificado(texto: string): string | null {
  const miolo = texto.trim();
  const [a, z] = [miolo[0], miolo.at(-1)];
  if (!((a === '{' && z === '}') || (a === '[' && z === ']'))) return null;
  try {
    JSON.parse(miolo);
  } catch {
    return null;
  }
  const pedacos: string[] = [];
  let inicio = 0;
  let i = 0;
  while (i < miolo.length) {
    const c = miolo.charCodeAt(i);
    if (c === 34) {
      // Texto: até a aspa que não está escapada.
      for (i++; miolo.charCodeAt(i) !== 34; i++) if (miolo.charCodeAt(i) === 92) i++;
      i++;
    } else if (c === 32 || c === 10 || c === 13 || c === 9) {
      pedacos.push(miolo.slice(inicio, i));
      while (i < miolo.length && [32, 10, 13, 9].includes(miolo.charCodeAt(i))) i++;
      inicio = i;
    } else i++;
  }
  pedacos.push(miolo.slice(inicio));
  return pedacos.join('');
}

/** Linhas iguais seguidas viram uma, com a conta de quantas eram. */
export function linhasRepetidas(texto: string): string | null {
  const linhas = texto.split('\n');
  const saida: string[] = [];
  let mudou = false;
  for (let i = 0; i < linhas.length; ) {
    const linha = linhas[i]!;
    let j = i + 1;
    while (j < linhas.length && linhas[j] === linha) j++;
    const repetidas = j - i - 1;
    const marca = `[previous line repeated ${repetidas} more times]`;
    if (repetidas > 0 && repetidas * (linha.length + 1) > marca.length + 1) {
      saida.push(linha, marca);
      mudou = true;
    } else saida.push(...linhas.slice(i, j));
    i = j;
  }
  return mudou ? saida.join('\n') : null;
}

export const ETAPAS: Record<Etapa, (texto: string) => string | null> = {
  ansi: semAnsi,
  json: jsonMinificado,
  linhas: linhasRepetidas,
  resumo: (texto) => resumirSaida(texto)?.texto ?? null,
  corte: cortarOMeio,
};
