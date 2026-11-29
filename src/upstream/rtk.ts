// Filtros de saída de comando do RTK (`vendor/9router/open-sse/rtk/filters/`), só os conferidos, para os perfis com perda
// do compressor (`src/server/proxy/compressao/`). Importado por caminho (`@/upstream/rtk`): são funções puras de texto e
// não precisam do motor carregado.
//
// Não usa o `compressMessages` do vendor (muda o corpo no lugar), o `safeApply` (escreve no console) nem o
// `autoDetectFilter`: ele decide por uma linha só e erra caro. Log com hora ("12:30:45 INFO") vira `grep` e o que passa
// da décima linha de cada "arquivo" some. Cada filtro aqui tem reconhecimento próprio, que exige o texto INTEIRO na
// forma esperada: na dúvida, o bloco fica como veio. Por que os outros filtros ficaram de fora: `rtk.test.ts`.
import { LS_NOISE_DIRS } from 'open-sse/rtk/constants.js';
import { find } from 'open-sse/rtk/filters/find.js';
import { gitDiff } from 'open-sse/rtk/filters/gitDiff.js';
import { gitLog } from 'open-sse/rtk/filters/gitLog.js';
import { grep } from 'open-sse/rtk/filters/grep.js';
import { ls } from 'open-sse/rtk/filters/ls.js';
import { SEARCH_LIST_HEADER_RE, searchList } from 'open-sse/rtk/filters/searchList.js';
import { smartTruncate } from 'open-sse/rtk/filters/smartTruncate.js';

/** O `ls` do vendor tem expressão quadrática: 80 mil espaços numa linha prendem o processo por segundos. */
export const LINHA_MAXIMA = 2_000;
export const BLOCO_MAXIMO = 256 * 1024;

export type FiltroDoRtk = 'git-diff' | 'git-log' | 'grep' | 'find' | 'search-list' | 'ls';

type Filtro = {
  id: FiltroDoRtk;
  /** O arquivo dele no vendor. */
  arquivo: string;
  reconhece: (linhas: string[], texto: string) => boolean;
  aplicar: (texto: string) => string;
  /** O que precisa continuar verdade no resultado; senão, o bloco fica como veio. */
  confere?: (linhas: string[], saida: string) => boolean;
};

const CAMINHO = /^(?:\.{0,2}[\\/]|[A-Za-z]:[\\/]|[^\s:]+[\\/])[^:]*$/;
/** `arquivo:linha:conteúdo`. O arquivo tem letra e barra ou extensão; caminho do Windows (`C:\…`) o vendor descarta. */
const OCORRENCIA = /^((?=[^:]*[A-Za-z])(?:[^:]*[\\/][^:]*|[^:]+\.\w{1,8})):(\d+):(?!\d+:)/;
const LINHA_DO_LS = /^[-dlbcps][rwxsStT-]{9}[.+@]?\s+\d+\s.*\s(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+(?:\d{4}|\d{2}:\d{2})\s+(.+)$/;

const FILTROS: Filtro[] = [
  {
    id: 'git-diff',
    arquivo: 'gitDiff.js',
    // Só o diff puro: com mensagem de commit na frente o filtro a apaga, e renomeação, binário e modo somem.
    reconhece: (linhas, texto) => linhas[0]!.startsWith('diff --git ') && !/^(?:rename |copy |similarity |dissimilarity |old mode |new mode |Binary files |GIT binary patch|Submodule )/m.test(texto),
    // O aviso final manda rodar um programa (`rtk`) que o agente não tem; os cortes já estão marcados no lugar deles.
    aplicar: (texto) => gitDiff(texto).replace(/\n?\[full diff: rtk [^\]\n]*\]$/, ''),
  },
  {
    id: 'git-log',
    arquivo: 'gitLog.js',
    // Commit decorado (`commit abc (tag: v1)`) não é reconhecido pelo filtro e vira parte do anterior; `git show` e
    // `git log -p` perdem o diff inteiro.
    reconhece: (linhas, texto) => /^commit [0-9a-f]{7,40}$/.test(linhas[0]!) && linhas.every((l) => !l.startsWith('commit ') || /^commit [0-9a-f]{7,40}$/.test(l)) && !/^diff --git /m.test(texto),
    aplicar: gitLog,
  },
  {
    id: 'grep',
    arquivo: 'grep.js',
    // Toda linha na forma, e os números subindo dentro de cada arquivo (é o que separa a busca de um log "host:porta:").
    // Linha com coluna (`a.ts:3:7: error`) é diagnóstico de compilador: nunca entra.
    reconhece: (linhas) => {
      if (linhas.length < 8) return false;
      const ultima = new Map<string, number>();
      return linhas.every((l) => {
        const [, arquivo, numero] = OCORRENCIA.exec(l) ?? [];
        if (!arquivo || /^[A-Za-z]$/.test(arquivo)) return false;
        const n = Number(numero);
        const subiu = n > (ultima.get(arquivo) ?? 0);
        ultima.set(arquivo, n);
        return subiu;
      });
    },
    aplicar: grep,
  },
  { id: 'find', arquivo: 'find.js', reconhece: (linhas) => linhas.length >= 20 && linhas.every((l) => CAMINHO.test(l)), aplicar: find },
  { id: 'search-list', arquivo: 'searchList.js', reconhece: (linhas) => SEARCH_LIST_HEADER_RE.test(linhas[0]!) && linhas.length > 10 && linhas.slice(1).every((l) => l.trim().startsWith('- ')), aplicar: searchList },
  {
    id: 'ls',
    arquivo: 'ls.js',
    // O filtro some com `dist`, `node_modules`, `.git`…: com um deles na listagem, o agente acharia que não existe.
    reconhece: (linhas) => /^total \d+/.test(linhas[0]!) && linhas.length > 6 && linhas.slice(1).every((l) => LINHA_DO_LS.test(l)) && !linhas.some((l) => LS_NOISE_DIRS.includes(LINHA_DO_LS.exec(l)?.[1] ?? '')),
    aplicar: ls,
    confere: (linhas, saida) =>
      linhas.slice(1).every((l) => {
        const nome = LINHA_DO_LS.exec(l)?.[1] ?? '';
        return nome === '.' || nome === '..' || saida.includes(nome);
      }),
  },
];

/** Os arquivos do vendor em uso (o guard confere que todo filtro de lá está classificado). */
export const ARQUIVOS_EM_USO = [...FILTROS.map((f) => f.arquivo), 'smartTruncate.js'];

const cabe = (texto: string, linhas: string[]) => texto.length <= BLOCO_MAXIMO && linhas.every((l) => l.length <= LINHA_MAXIMA);

/** A saída resumida pelo filtro que a reconhece. Null = nenhum reconhece, não encolheu, ou perderia o que não pode. */
export function resumirSaida(texto: string): { texto: string; filtro: FiltroDoRtk } | null {
  const linhas = texto.split('\n');
  if (!cabe(texto, linhas)) return null;
  const cheias = linhas.map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() !== '');
  if (!cheias.length) return null;
  const filtro = FILTROS.find((f) => f.reconhece(cheias, texto));
  if (!filtro) return null;
  const saida = filtro.aplicar(texto);
  if (typeof saida !== 'string' || !saida.trim() || saida.length >= texto.length) return null;
  if (filtro.confere && !filtro.confere(cheias, saida)) return null;
  return { texto: saida, filtro: filtro.id };
}

/** Corta o meio de uma saída de 250 linhas ou mais (fica o começo e o fim, com a conta do que saiu). Null = não encolheu. */
export function cortarOMeio(texto: string): string | null {
  const linhas = texto.split('\n');
  if (texto.length > BLOCO_MAXIMO * 4 || linhas.some((l) => l.length > LINHA_MAXIMA)) return null;
  const saida = smartTruncate(texto);
  return saida.length < texto.length ? saida : null;
}
